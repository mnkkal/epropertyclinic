import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { getServerEnvironment } from "@/lib/env/server";
import { sql } from "drizzle-orm";
import * as schema from "@/lib/db/schema";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const env = getServerEnvironment();
  let dbConnected = false;
  let dbError = null;
  let propertiesCount = 0;
  let usersCount = 0;

  try {
    const dbInstance = await getDb();
    const [propRes, userRes] = await Promise.all([
      dbInstance.select({ count: sql`count(*)` }).from(schema.properties),
      dbInstance.select({ count: sql`count(*)` }).from(schema.users),
    ]);
    propertiesCount = Number(propRes[0]?.count || 0);
    usersCount = Number(userRes[0]?.count || 0);
    dbConnected = true;
  } catch (err: any) {
    dbError = err.message || String(err);
  }

  let dbHost = "none";
  if (process.env.DATABASE_URL) {
    try {
      dbHost = new URL(process.env.DATABASE_URL).hostname;
    } catch {
      dbHost = "malformed_url";
    }
  }

  return NextResponse.json({
    status: dbConnected ? "healthy" : "error",
    service: "Property Clinic Nagpur Platform",
    timestamp: new Date().toISOString(),
    database: {
      connected: dbConnected,
      error: dbError,
      propertiesCount,
      usersCount,
      host: dbHost,
      hasDatabaseUrl: Boolean(process.env.DATABASE_URL),
    },
    auth: {
      hasSmsApiKey: Boolean(process.env.TWO_FACTOR_API_KEY),
      hasAdminSecret: Boolean(process.env.ADMIN_SECRET),
    },
    storage: {
      hasCloudinary: Boolean(
        process.env.CLOUDINARY_CLOUD_NAME &&
          process.env.CLOUDINARY_API_KEY &&
          process.env.CLOUDINARY_API_SECRET
      ),
      hasMediaSupabase: Boolean(
        (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.PC_VERIFICATION_SUPABASE_URL) &&
          (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.PC_VERIFICATION_SUPABASE_SECRET_KEY)
      ),
      hasVerificationStorage: Boolean(
        process.env.PC_VERIFICATION_SUPABASE_URL &&
          process.env.PC_VERIFICATION_SUPABASE_SECRET_KEY
      ),
    },
    env: {
      nodeEnv: process.env.NODE_ENV,
      pcEnv: process.env.PC_ENV || "unset",
      vercel: Boolean(process.env.VERCEL),
    },
  }, {
    status: dbConnected ? 200 : 500,
  });
}
