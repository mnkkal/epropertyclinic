/**
 * Central Server-Only Environment Isolation Module (Plan 2)
 *
 * Enforces strict environment isolation. In local development (`PC_ENV=local`),
 * any attempt to connect to a remote host (e.g. *.supabase.co, AWS, Cloudinary)
 * is rejected before any network request can be opened.
 */

export class RemoteTargetBlockedError extends Error {
  constructor(targetUrl: string, reason: string) {
    super(`[SECURITY VIOLATION] Remote connection to "${targetUrl}" blocked: ${reason}`);
    this.name = "RemoteTargetBlockedError";
  }
}

export type AppEnvironment = "local" | "staging" | "production";

export interface ServerEnvironmentConfig {
  environment: AppEnvironment;
  allowRemoteConnections: boolean;
  databaseUrl: string;
  databaseMigrationUrl?: string;
  supabaseUrl?: string;
  supabaseServiceRoleKey?: string;
  mediaProvider: "local" | "cloudinary";
  backupProvider: "local" | "minio" | "s3";
  backupDirectory: string;
  isLoopbackOnly: boolean;
}

const LOOPBACK_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "::1",
  "[::1]",
  "0.0.0.0",
  "host.docker.internal",
  "supabase_db",
  "supabase_storage",
  "minio",
]);

const FORBIDDEN_REMOTE_PATTERNS = [
  /\.supabase\.co/i,
  /amazonaws\.com/i,
  /cloudinary\.com/i,
  /api\.2factor\.in/i,
];

export function isLoopbackHost(hostname: string): boolean {
  if (!hostname) return false;
  const clean = hostname.toLowerCase().trim();
  if (LOOPBACK_HOSTS.has(clean)) return true;
  if (clean.startsWith("127.")) return true;
  return false;
}

export function assertSafeLocalTarget(urlOrHost: string | undefined, targetDescription: string): void {
  if (!urlOrHost) return;

  const isVercel = process.env.VERCEL === "1";
  const isProd = process.env.PC_ENV === "production" || (process.env.NODE_ENV === "production" && isVercel);
  const allowRemote = process.env.PC_ALLOW_REMOTE_CONNECTIONS === "true" || isProd;

  // Remote connections are permitted in production or when explicitly enabled
  if (allowRemote) {
    return;
  }

  // Check forbidden remote domain patterns in local mode
  for (const pattern of FORBIDDEN_REMOTE_PATTERNS) {
    if (pattern.test(urlOrHost)) {
      throw new RemoteTargetBlockedError(
        urlOrHost,
        `Matched forbidden remote domain pattern ${pattern} for ${targetDescription} during local development.`
      );
    }
  }

  // Parse host from URL if applicable
  let host = urlOrHost;
  try {
    if (urlOrHost.includes("://")) {
      const parsed = new URL(urlOrHost);
      host = parsed.hostname;
    }
  } catch {
    // If not a standard URL, treat as hostname:port
    host = urlOrHost.split(":")[0];
  }

  if (!isLoopbackHost(host)) {
    throw new RemoteTargetBlockedError(
      urlOrHost,
      `Host "${host}" is not an authorized loopback address for local development.`
    );
  }
}

export function getServerEnvironment(): ServerEnvironmentConfig {
  // Ensure server-only execution
  if (typeof window !== "undefined") {
    throw new Error("Fatal: server environment module loaded on client side.");
  }

  const isVercel = process.env.VERCEL === "1";
  const isProd = process.env.PC_ENV === "production" || (process.env.NODE_ENV === "production" && isVercel);

  const environment: AppEnvironment =
    (process.env.PC_ENV as AppEnvironment) || (isProd ? "production" : "local");
  const allowRemoteConnections =
    process.env.PC_ALLOW_REMOTE_CONNECTIONS === "true" || isProd;

  const databaseUrl =
    process.env.DATABASE_URL || "postgres://postgres:postgres@127.0.0.1:54322/postgres";
  const supabaseUrl = process.env.SUPABASE_URL || "http://127.0.0.1:54321";

  // Validate all active endpoints against remote access if in local mode
  if (environment === "local" && !allowRemoteConnections) {
    assertSafeLocalTarget(databaseUrl, "DATABASE_URL");
    if (process.env.DATABASE_MIGRATION_URL) {
      assertSafeLocalTarget(process.env.DATABASE_MIGRATION_URL, "DATABASE_MIGRATION_URL");
    }
    if (supabaseUrl) {
      assertSafeLocalTarget(supabaseUrl, "SUPABASE_URL");
    }
    if (process.env.PC_VERIFICATION_SUPABASE_URL) {
      assertSafeLocalTarget(
        process.env.PC_VERIFICATION_SUPABASE_URL,
        "PC_VERIFICATION_SUPABASE_URL"
      );
    }
  }

  return {
    environment,
    allowRemoteConnections,
    databaseUrl,
    databaseMigrationUrl: process.env.DATABASE_MIGRATION_URL,
    supabaseUrl,
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    mediaProvider: (process.env.MEDIA_PROVIDER as "local" | "cloudinary") || "local",
    backupProvider: (process.env.BACKUP_PROVIDER as "local" | "minio" | "s3") || "local",
    backupDirectory: process.env.BACKUP_DIRECTORY || ".vassgo-local-backups",
    isLoopbackOnly: environment === "local" && !allowRemoteConnections,
  };
}
