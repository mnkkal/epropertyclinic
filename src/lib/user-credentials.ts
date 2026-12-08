import crypto from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";

let tableEnsured = false;

export async function ensureUserCredentialsTable() {
  const db = await getDb();
  if (!tableEnsured) {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS app.user_credentials (
        user_id TEXT PRIMARY KEY,
        password_hash TEXT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    tableEnsured = true;
  }
  return db;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPasswordHash(password: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) {
    return false;
  }
  try {
    const expectedBuf = Buffer.from(expectedHex, "hex");
    const derivedBuf = crypto.scryptSync(password, salt, expectedBuf.length);
    if (derivedBuf.length !== expectedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

export async function setUserPassword(userId: string, password: string): Promise<void> {
  const db = await ensureUserCredentialsTable();
  const hash = hashPassword(password);
  await db.execute(sql`
    INSERT INTO app.user_credentials (user_id, password_hash, updated_at)
    VALUES (${userId}, ${hash}, NOW())
    ON CONFLICT (user_id) DO UPDATE
    SET password_hash = EXCLUDED.password_hash,
        updated_at = NOW()
  `);
}

export async function verifyUserPassword(userId: string, password: string): Promise<boolean> {
  const db = await ensureUserCredentialsTable();
  const res = await db.execute(sql`
    SELECT password_hash FROM app.user_credentials WHERE user_id = ${userId} LIMIT 1
  `);
  const rows = (res as { rows?: Array<{ password_hash: string }> }).rows ??
    (Array.isArray(res) ? (res as Array<{ password_hash: string }>) : []);
  if (rows.length === 0 || !rows[0]?.password_hash) {
    return false;
  }
  return verifyPasswordHash(password, rows[0].password_hash);
}
