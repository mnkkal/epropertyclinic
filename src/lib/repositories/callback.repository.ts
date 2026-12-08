import { getDb, schema } from '../db/client';
import { matchUser } from './utils';
import { eq, or, desc, and, sql } from 'drizzle-orm';
import {
  CallbackRequest,
  CallbackCallTime,
  CallbackStatus,
  CallbackNotes,
  CallbackHistoryItem,
} from '@/types';
import crypto from 'node:crypto';

function deterministicUuid(namespace: string, input: string): string {
  const hash = crypto.createHash('sha256').update(`${namespace}:${input}`).digest('hex');
  return [
    hash.substring(0, 8),
    hash.substring(8, 12),
    '4' + hash.substring(13, 16),
    ((parseInt(hash.substring(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, '0') + hash.substring(18, 20),
    hash.substring(20, 32),
  ].join('-');
}

export class CallbackRepository {
  private async mapCallbackDto(row: any): Promise<CallbackRequest> {
    const db = await getDb();
    const user = row.userId ? (await db.select({ legacyId: schema.users.legacyId }).from(schema.users).where(eq(schema.users.id, row.userId)).limit(1))[0] : null;
    const staff = row.handledBy ? (await db.select({ name: schema.users.name }).from(schema.users).where(eq(schema.users.id, row.handledBy)).limit(1))[0] : null;

    const eventRows = await db
      .select()
      .from(schema.callbackEvents)
      .where(eq(schema.callbackEvents.callbackId, row.id))
      .orderBy(desc(schema.callbackEvents.at));

    const history: CallbackHistoryItem[] = eventRows.map((e: any) => ({
      id: e.id,
      at: e.at ? new Date(e.at).toISOString() : new Date().toISOString(),
      staffName: e.staffName || null,
      action: e.action,
    }));

    return {
      id: row.id,
      requestCode: row.requestCode,
      userId: user?.legacyId || row.userId || undefined,
      customerName: row.customerName || undefined,
      loggedIn: row.loggedIn,
      userRoleLabel: row.userRoleLabel || undefined,
      mobile: row.mobile,
      email: row.email || undefined,
      askedFrom: row.askedFrom,
      draftListingSummary: row.draftListingSummary || undefined,
      callTime: row.callTime as CallbackCallTime,
      description: row.description || undefined,
      status: row.status as CallbackStatus,
      triesCount: row.triesCount,
      handledBy: staff?.name || undefined,
      handlingSince: row.handlingSince ? new Date(row.handlingSince).toISOString() : undefined,
      notes: (row.notes || {
        whatTheyWantToDo: '',
        theirRequirement: '',
        problemTheyFace: '',
        whatWeDidNextStep: '',
      }) as CallbackNotes,
      history,
      createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
      updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : new Date().toISOString(),
    };
  }

  public async getCallbackCountToday(mobile: string): Promise<number> {
    if (!mobile) return 0;
    const db = await getDb();
    const clean = mobile.replace(/\D/g, '').slice(-10);

    const countRow = await db
      .select({ count: sql<number>`count(*)` })
      .from(schema.callbackRequests)
      .where(and(
        sql`RIGHT(REGEXP_REPLACE(${schema.callbackRequests.mobile}, '[^0-9]', '', 'g'), 10) = ${clean}`,
        sql`${schema.callbackRequests.createdAt} >= date_trunc('day', NOW() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata'`
      ));

    return Number(countRow[0]?.count || 0);
  }

  public async getOpenCallbackForClient(params: { id?: string | null; mobile?: string | null }): Promise<CallbackRequest | null> {
    const db = await getDb();
    let query = db.select().from(schema.callbackRequests);

    const conditions = [
      or(eq(schema.callbackRequests.status, 'new'), eq(schema.callbackRequests.status, 'handling'))
    ];

    if (params.id) {
      conditions.push(eq(schema.callbackRequests.id, params.id));
    } else if (params.mobile) {
      const clean = params.mobile.replace(/\D/g, '').slice(-10);
      conditions.push(sql`RIGHT(REGEXP_REPLACE(${schema.callbackRequests.mobile}, '[^0-9]', '', 'g'), 10) = ${clean}`);
    } else {
      return null;
    }

    const rows = await query.where(and(...conditions)).orderBy(desc(schema.callbackRequests.createdAt)).limit(1);
    if (rows.length === 0) return null;
    return await this.mapCallbackDto(rows[0]);
  }

  public async createCallbackRequest(input: {
    userId?: string;
    customerName?: string;
    loggedIn: boolean;
    userRoleLabel?: string;
    mobile: string;
    email?: string;
    askedFrom: string;
    draftListingSummary?: string;
    callTime: CallbackCallTime;
    description?: string;
  }): Promise<{ ok: boolean; success: boolean; status: number; error?: string; limitReached?: boolean; request?: CallbackRequest }> {
    const db = await getDb();
    const cleanMobile = input.mobile.replace(/\D/g, '').slice(-10);

    // Rate limit check
    const countToday = await this.getCallbackCountToday(cleanMobile);
    if (countToday >= 3) {
      return {
        ok: false,
        success: false,
        status: 429,
        error: 'Daily callback request limit reached (maximum 3 requests per day)',
        limitReached: true,
      };
    }

    // Resolve user UUID
    let userUuid: string | null = null;
    if (input.userId) {
      const u = (await db.select({ id: schema.users.id }).from(schema.users).where(matchUser(input.userId)).limit(1))[0];
      userUuid = u?.id || null;
    }

    // Query max request_code number to avoid collisions
    const maxRow = await db.select({
      maxCode: sql<string>`MAX(${schema.callbackRequests.requestCode})`,
    }).from(schema.callbackRequests);

    let nextNum = 1;
    if (maxRow[0]?.maxCode) {
      const match = maxRow[0].maxCode.match(/\d+/);
      if (match) {
        nextNum = parseInt(match[0], 10) + 1;
      }
    }
    const requestCode = `CB-${String(nextNum).padStart(4, '0')}`;
    const cbId = `cb-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
    const cbUuid = deterministicUuid('vassgo:callback', cbId);

    const inserted = await db.insert(schema.callbackRequests).values({
      id: cbUuid,
      requestCode,
      userId: userUuid,
      customerName: input.customerName || null,
      loggedIn: input.loggedIn,
      userRoleLabel: input.userRoleLabel || null,
      mobile: cleanMobile,
      email: input.email || null,
      askedFrom: input.askedFrom,
      draftListingSummary: input.draftListingSummary || null,
      callTime: input.callTime,
      description: input.description || null,
      status: 'new',
    }).returning();

    await db.insert(schema.callbackEvents).values({
      callbackId: cbUuid,
      action: 'Request received (pop-up + sound to all staff)',
    });

    const res = await this.mapCallbackDto(inserted[0]);
    return { ok: true, success: true, status: 201, request: res };
  }

  public async cancelCallbackByCustomer(id: string, mobile: string): Promise<{ ok: boolean; success: boolean; status: number; error?: string; request?: CallbackRequest }> {
    const db = await getDb();
    const cleanMobile = mobile.replace(/\D/g, '').slice(-10);

    const rows = await db.select().from(schema.callbackRequests).where(eq(schema.callbackRequests.id, id)).limit(1);
    if (rows.length === 0) return { ok: false, success: false, status: 404, error: 'Callback not found' };

    const req = rows[0];
    const reqMobile = req.mobile.replace(/\D/g, '').slice(-10);
    if (reqMobile !== cleanMobile) {
      return { ok: false, success: false, status: 403, error: 'Unauthorized to cancel this callback' };
    }

    const updated = await db.update(schema.callbackRequests).set({
      status: 'cancelled_by_customer',
      updatedAt: new Date(),
    }).where(eq(schema.callbackRequests.id, id)).returning();

    await db.insert(schema.callbackEvents).values({
      callbackId: id,
      action: 'Cancelled by customer',
    });

    const mapped = await this.mapCallbackDto(updated[0]);
    return { ok: true, success: true, status: 200, request: mapped };
  }

  public async getAllCallbackRequests(): Promise<{ requests: CallbackRequest[]; total: number }> {
    const db = await getDb();
    const rows = await db.select().from(schema.callbackRequests).orderBy(desc(schema.callbackRequests.createdAt));
    const results: CallbackRequest[] = [];
    for (const r of rows) {
      results.push(await this.mapCallbackDto(r));
    }
    return { requests: results, total: results.length };
  }

  public async takeCallbackRequest(id: string, staffName: string): Promise<CallbackRequest | null> {
    const db = await getDb();
    const rows = await db.select().from(schema.callbackRequests).where(eq(schema.callbackRequests.id, id)).limit(1);
    if (rows.length === 0) return null;

    const staffRow = (await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.name, staffName)).limit(1))[0];

    const updated = await db.update(schema.callbackRequests).set({
      status: 'handling',
      handledBy: staffRow?.id || null,
      handlingSince: new Date(),
      updatedAt: new Date(),
    }).where(eq(schema.callbackRequests.id, id)).returning();

    await db.insert(schema.callbackEvents).values({
      callbackId: id,
      staffName,
      action: `Claimed by ${staffName}`,
    });

    return await this.mapCallbackDto(updated[0]);
  }

  public async updateCallbackByAdmin(
    id: string,
    staffName: string,
    updates: { status?: CallbackStatus; notes?: Partial<CallbackNotes> }
  ): Promise<CallbackRequest | null> {
    const db = await getDb();
    const rows = await db.select().from(schema.callbackRequests).where(eq(schema.callbackRequests.id, id)).limit(1);
    if (rows.length === 0) return null;

    const req = rows[0];
    const patch: any = { updatedAt: new Date() };
    if (updates.status) patch.status = updates.status;
    if (updates.notes) {
      patch.notes = { ...((req.notes as any) || {}), ...updates.notes };
    }

    const updated = await db.update(schema.callbackRequests).set(patch).where(eq(schema.callbackRequests.id, id)).returning();

    await db.insert(schema.callbackEvents).values({
      callbackId: id,
      staffName,
      action: updates.status ? `Status changed to ${updates.status} by ${staffName}` : `Notes updated by ${staffName}`,
    });

    return await this.mapCallbackDto(updated[0]);
  }
}

export const callbackRepository = new CallbackRepository();
