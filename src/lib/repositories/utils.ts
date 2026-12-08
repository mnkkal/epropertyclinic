import { eq, or } from 'drizzle-orm';
import { schema } from '../db/client';
import crypto from 'node:crypto';

export function isUuid(val: string): boolean {
  if (!val || typeof val !== 'string') return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
}

export function matchProperty(idOrCode: string) {
  if (isUuid(idOrCode)) {
    return or(eq(schema.properties.id, idOrCode), eq(schema.properties.listingCode, idOrCode));
  }
  return eq(schema.properties.listingCode, idOrCode);
}

export function matchUser(idOrLegacy: string) {
  if (isUuid(idOrLegacy)) {
    return or(eq(schema.users.id, idOrLegacy), eq(schema.users.legacyId, idOrLegacy));
  }
  return eq(schema.users.legacyId, idOrLegacy);
}

export function deterministicUuid(namespace: string, input: string): string {
  const hash = crypto.createHash('sha256').update(`${namespace}:${input}`).digest('hex');
  return [
    hash.substring(0, 8),
    hash.substring(8, 12),
    '4' + hash.substring(13, 16),
    ((parseInt(hash.substring(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, '0') + hash.substring(18, 20),
    hash.substring(20, 32),
  ].join('-');
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
