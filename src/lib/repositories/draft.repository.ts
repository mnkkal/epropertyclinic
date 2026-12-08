import { getDb, schema } from '../db/client';
import { eq } from 'drizzle-orm';
import { matchUser } from './utils';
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

export class DraftRepository {
  public async getListingDraft(userId: string): Promise<{ data: Record<string, unknown>; updatedAt: string } | null> {
    if (!userId) return null;
    const db = await getDb();

    // Resolve user UUID
    const u = (await db.select({ id: schema.users.id }).from(schema.users).where(matchUser(userId)).limit(1))[0];
    if (!u) return null;

    const rows = await db.select().from(schema.listingDrafts).where(eq(schema.listingDrafts.userId, u.id)).limit(1);
    if (rows.length === 0) return null;

    return {
      data: (rows[0].formData as Record<string, unknown>) || {},
      updatedAt: rows[0].updatedAt ? new Date(rows[0].updatedAt).toISOString() : new Date().toISOString(),
    };
  }

  public async saveListingDraft(userId: string, data: Record<string, unknown>): Promise<string> {
    if (!userId) throw new Error('User ID is required to save listing draft');
    const db = await getDb();

    const u = (await db.select({ id: schema.users.id }).from(schema.users).where(matchUser(userId)).limit(1))[0];
    if (!u) throw new Error(`User not found: ${userId}`);

    const draftUuid = deterministicUuid('vassgo:draft', u.id);
    const step = typeof (data as any)?.step === 'number' ? (data as any).step : 1;
    const now = new Date();

    await db.insert(schema.listingDrafts).values({
      id: draftUuid,
      userId: u.id,
      step,
      formData: data,
      version: 1,
      updatedAt: now,
    }).onConflictDoUpdate({
      target: schema.listingDrafts.userId,
      set: {
        step,
        formData: data,
        updatedAt: now,
      },
    });

    return now.toISOString();
  }

  public async clearListingDraft(userId: string): Promise<void> {
    if (!userId) return;
    const db = await getDb();

    const u = (await db.select({ id: schema.users.id }).from(schema.users).where(matchUser(userId)).limit(1))[0];
    if (!u) return;

    await db.delete(schema.listingDrafts).where(eq(schema.listingDrafts.userId, u.id));
  }
}

export const draftRepository = new DraftRepository();
