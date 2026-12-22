import postgres from 'postgres';
import { drizzle as drizzlePostgres } from 'drizzle-orm/postgres-js';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { PGlite } from '@electric-sql/pglite';
import * as schema from './schema';
import { getServerEnvironment, isLoopbackHost } from '../env/server';
import fs from 'node:fs';
import path from 'node:path';

let postgresClient: ReturnType<typeof postgres> | null = null;
let pgliteClient: PGlite | null = null;
let dbInstance: any = null;

export interface DbClientConfig {
  connectionString?: string;
  maxConnections?: number;
  statementTimeoutMs?: number;
  usePgliteFallback?: boolean;
  pgliteDataDir?: string;
}

/**
 * Initializes and returns the active Drizzle database client.
 * Strictly verifies environment isolation via `getServerEnvironment()`.
 */
export async function getDb(config?: DbClientConfig) {
  if (dbInstance) {
    return dbInstance;
  }

  const env = getServerEnvironment();
  const connectionUrl = config?.connectionString || env.databaseUrl;

  // If a connection string is provided and not explicitly pglite/memory, attempt postgres.js
  if (connectionUrl && !connectionUrl.startsWith('pglite://') && !connectionUrl.startsWith('memory://') && !config?.usePgliteFallback) {
    let isValidHost = false;
    try {
      const url = new URL(connectionUrl);
      isValidHost = isLoopbackHost(url.hostname);
    } catch {
      isValidHost = false;
    }

    if (!isValidHost && env.isLoopbackOnly) {
      throw new Error(`[Security Violation] Database host is not allowed in local mode.`);
    }

    const isRemote = !isValidHost || connectionUrl.includes('supabase') || connectionUrl.includes('pooler');
    const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';

    try {
      const max = config?.maxConnections ?? (isProd ? 10 : 5);
      const timeoutSeconds = Math.ceil((config?.statementTimeoutMs ?? 8000) / 1000);

      const client = postgres(connectionUrl, {
        max,
        idle_timeout: 20,
        connect_timeout: isRemote ? 10 : 3,
        prepare: false, // Transaction pooling / PgBouncer friendly
        ssl: isRemote ? 'require' : false,
        connection: {
          statement_timeout: timeoutSeconds * 1000,
        },
      });

      // Probe connection quickly
      await client`SELECT 1`;
      postgresClient = client;
      dbInstance = drizzlePostgres(postgresClient, { schema });
      return dbInstance;
    } catch (err: any) {
      console.error('[PostgreSQL Connection Failed]:', err?.message || err);
      if (isProd) {
        const sanitizedUrl = connectionUrl.replace(/:[^:@]+@/, ':***@');
        throw new Error(`Database connection failed to ${sanitizedUrl}: ${err.message}`);
      }
      // If external postgres server is not listening on localhost in local dev, fall back to embedded PGlite
      // for local-first testing and zero-setup developer experience
    }
  }

  if (process.env.NODE_ENV === 'production' || process.env.VERCEL === '1') {
    throw new Error('Production environment requires a PostgreSQL connection. Please configure DATABASE_URL in Vercel project settings.');
  }

  // Fallback to embedded PGlite (local embedded PostgreSQL 16 WASM)
  const defaultDataDir = process.env.NODE_ENV === 'test' && !process.env.PGLITE_PERSIST_TESTS
    ? undefined
    : path.resolve(/*turbopackIgnore: true*/ process.cwd(), '.vassgo-data/pgdata');

  const dataDir = config?.pgliteDataDir || (process.env.PGLITE_DATA_DIR ? path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.PGLITE_DATA_DIR) : defaultDataDir);

  if (dataDir && !fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  try {
    pgliteClient = new PGlite(dataDir);
    await pgliteClient.waitReady;
  } catch {
    // If the dataDir was corrupted by an unclean process exit, recover by clearing and re-initializing
    if (dataDir && fs.existsSync(dataDir)) {
      fs.rmSync(dataDir, { recursive: true, force: true });
      fs.mkdirSync(dataDir, { recursive: true });
    }
    pgliteClient = new PGlite(dataDir);
    await pgliteClient.waitReady;
  }

  // Run initial migrations if the schemas do not exist
  await runInitialMigrationsIfPending(pgliteClient);

  dbInstance = drizzlePglite(pgliteClient, { schema });
  return dbInstance;
}

/**
 * Executes a function within a transactional boundary.
 */
export async function withTransaction<T>(
  callback: (tx: any) => Promise<T>
): Promise<T> {
  const db = await getDb();
  return await db.transaction(callback);
}

/**
 * Closes the active database connection pool (useful for test teardown).
 */
export async function closeDb(): Promise<void> {
  if (postgresClient) {
    await postgresClient.end();
    postgresClient = null;
  }
  if (pgliteClient) {
    await pgliteClient.close();
    pgliteClient = null;
  }
  dbInstance = null;
}

/**
 * Runs migration scripts on a PGlite instance if app schema is missing.
 */
async function runInitialMigrationsIfPending(client: PGlite): Promise<void> {
  const check = await client.query<{ exists: boolean }>(`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.schemata WHERE schema_name = 'app'
    ) AS "exists";
  `);

  if (!check.rows[0]?.exists) {
    const migrationsDir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), 'supabase/migrations');
    if (fs.existsSync(/*turbopackIgnore: true*/ migrationsDir)) {
      const sqlFiles = fs.readdirSync(/*turbopackIgnore: true*/ migrationsDir)
        .filter(f => f.endsWith('.sql'))
        .sort();

      for (const file of sqlFiles) {
        const sqlContent = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
        await client.exec(sqlContent);
      }
    }
  }

  // Ensure column type upgrades are applied to existing instances
  try {
    await client.exec(`
      ALTER TABLE app.asset_locations ALTER COLUMN storage_key TYPE TEXT;
      ALTER TABLE app.asset_locations ALTER COLUMN public_id TYPE TEXT;
      ALTER TABLE app.users ADD COLUMN IF NOT EXISTS is_lifetime_free BOOLEAN NOT NULL DEFAULT false;
    `);
  } catch {
    // Ignore if table doesn't exist yet
  }

  await client.exec(`
    ALTER TABLE IF EXISTS app.properties
      ADD COLUMN IF NOT EXISTS verification jsonb,
      ADD COLUMN IF NOT EXISTS video_url text;
  `);
}

export { schema };
