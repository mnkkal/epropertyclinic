import { getDb, schema } from '../db/client';
import { matchUser } from './utils';
import { eq, or, desc } from 'drizzle-orm';
import { DocumentAccessLog } from '@/types';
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

export class VerificationRepository {
  public async logDocumentAccess(entry: Omit<DocumentAccessLog, 'id' | 'accessedAt'>): Promise<DocumentAccessLog> {
    const db = await getDb();

    // Resolve user UUID
    const u = (await db.select({ id: schema.users.id }).from(schema.users).where(matchUser(entry.accessedBy)).limit(1))[0];
    const userUuid = u?.id || entry.accessedBy;

    // Resolve document UUID if valid
    const docRow = (await db.select({ id: schema.verificationDocuments.id }).from(schema.verificationDocuments).where(eq(schema.verificationDocuments.legacyHandle, entry.documentId)).limit(1))[0];

    const logId = `doclog-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const logUuid = deterministicUuid('vassgo:event', logId);
    const now = new Date();

    await db.insert(schema.documentAccessLogs).values({
      id: logUuid,
      documentId: docRow?.id || null,
      documentHandle: entry.documentId,
      accessedBy: userUuid,
      accessorRole: entry.accessorRole,
      accessorName: entry.accessorName,
      action: entry.action,
      ipAddress: entry.ipAddress || null,
      accessedAt: now,
    });

    return {
      id: logUuid,
      documentId: entry.documentId,
      accessedBy: entry.accessedBy,
      accessorRole: entry.accessorRole,
      accessorName: entry.accessorName,
      action: entry.action,
      ipAddress: entry.ipAddress,
      accessedAt: now.toISOString(),
    };
  }

  public async getDocumentAccessLogs(limit: number = 100): Promise<DocumentAccessLog[]> {
    const db = await getDb();
    const rows = await db
      .select({
        id: schema.documentAccessLogs.id,
        documentHandle: schema.documentAccessLogs.documentHandle,
        accessorRole: schema.documentAccessLogs.accessorRole,
        accessorName: schema.documentAccessLogs.accessorName,
        action: schema.documentAccessLogs.action,
        ipAddress: schema.documentAccessLogs.ipAddress,
        accessedAt: schema.documentAccessLogs.accessedAt,
        userLegacyId: schema.users.legacyId,
        userId: schema.users.id,
      })
      .from(schema.documentAccessLogs)
      .leftJoin(schema.users, eq(schema.users.id, schema.documentAccessLogs.accessedBy))
      .orderBy(desc(schema.documentAccessLogs.accessedAt))
      .limit(limit);

    return rows.map((r: any) => ({
      id: r.id,
      documentId: r.documentHandle || 'unknown',
      accessedBy: r.userLegacyId || r.userId || 'unknown',
      accessorRole: r.accessorRole as any,
      accessorName: r.accessorName,
      action: r.action as any,
      ipAddress: r.ipAddress || undefined,
      accessedAt: r.accessedAt ? new Date(r.accessedAt).toISOString() : new Date().toISOString(),
    }));
  }
}

export const verificationRepository = new VerificationRepository();
