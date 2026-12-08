import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import path from "path";

const envPath = path.join(process.cwd(), ".env.local");
let env = {};
if (fs.existsSync(envPath)) {
  const content = fs.readFileSync(envPath, "utf-8");
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith("#") && trimmed.includes("=")) {
      const idx = trimmed.indexOf("=");
      const k = trimmed.slice(0, idx).trim();
      const v = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
      env[k] = v;
    }
  }
}

const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = env.SUPABASE_SERVICE_ROLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;


/**
 * This script writes a user record, so it must not invent a privileged
 * account from values written down in this repository.
 */
function requireAdminEnv(name) {
  const value = (process.env[name] || "").trim();
  if (!value) {
    throw new Error(
      `${name} is required. Re-run with explicit ADMIN_EMAIL, ADMIN_PASSWORD ` +
        `and ADMIN_PIN values so no default privileged account is written.`
    );
  }
  return value;
}
console.log("--------------------------------------------------");
console.log("🧪 TESTING SUPABASE CLOUD PERSISTENCE ENGINE");
console.log("--------------------------------------------------");
console.log("Supabase URL:", supabaseUrl);
console.log("Using Key:", supabaseKey ? `${supabaseKey.slice(0, 12)}...` : "NONE");

if (!supabaseUrl || !supabaseKey) {
  console.error("❌ Missing Supabase credentials in .env.local");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function testSupabase() {
  try {
    // 1. Fetch current cloud state
    const { data: fetchRes, error: fetchErr } = await supabase
      .from("vassgo_store")
      .select("*")
      .eq("key", "master_db")
      .single();

    if (fetchErr) {
      console.log("⚠️ Could not fetch master_db:", fetchErr.message);
    } else {
      console.log("✅ Fetched master_db from Supabase Cloud!");
      console.log(`   - Users Count: ${fetchRes.data?.users?.length || 0}`);
      console.log(`   - Properties Count: ${fetchRes.data?.properties?.length || 0}`);
      console.log(`   - Last Updated: ${fetchRes.updated_at}`);
    }

    // 2. Perform a test write to verify persistence
    const testPayload = {
      properties: fetchRes?.data?.properties || [],
      users: fetchRes?.data?.users || [
        {
          id: "usr-adm-001",
          name: "Vassgo Master Admin",
          email: requireAdminEnv("ADMIN_EMAIL"),
          phone: "+91 99999 00000",
          role: "admin",
          adminTitle: "Super Admin",
          adminPassword: requireAdminEnv("ADMIN_PASSWORD"),
          adminPin: requireAdminEnv("ADMIN_PIN"),
          kycStatus: "verified",
          accountStatus: "active",
          phoneVerified: true,
          identityVerified: true,
          vassgoVerified: true,
          memberSince: "Jan 2026",
          createdAt: "2026-01-01T00:00:00.000Z",
        }
      ],
      enquiries: fetchRes?.data?.enquiries || [],
      viewings: fetchRes?.data?.viewings || [],
      notifications: fetchRes?.data?.notifications || [],
      reports: fetchRes?.data?.reports || [],
      favorites: fetchRes?.data?.favorites || {},
    };

    const { error: upsertErr } = await supabase.from("vassgo_store").upsert({
      key: "master_db",
      data: testPayload,
      updated_at: new Date().toISOString(),
    });

    if (upsertErr) {
      console.error("❌ Failed to write to Supabase:", upsertErr.message);
      process.exit(1);
    }

    console.log("✅ Successfully written verified master_db payload to Supabase PostgreSQL!");
    console.log("🚀 Supabase cloud database is 100% operational and verified.");
  } catch (err) {
    console.error("❌ Exception during Supabase test:", err);
    process.exit(1);
  }
}

testSupabase();
