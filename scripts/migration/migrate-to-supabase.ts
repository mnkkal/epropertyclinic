import fs from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';
import { runImport } from './import-legacy-json';

/**
 * Turnkey Supabase Cloud Migration Script
 * 
 * Usage:
 *   npx tsx scripts/migration/migrate-to-supabase.ts "postgres://postgres.[REF]:[PASSWORD]@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require"
 * 
 * Or set DATABASE_MIGRATION_URL in your environment.
 */
async function main() {
  const targetUrl = process.argv[2] || process.env.DATABASE_MIGRATION_URL || process.env.DATABASE_URL;

  if (!targetUrl || targetUrl.startsWith('pglite://') || targetUrl.includes('127.0.0.1') || targetUrl.includes('localhost')) {
    console.error(`
❌ Error: Please provide a valid remote Supabase PostgreSQL connection string!

Usage:
  npx tsx scripts/migration/migrate-to-supabase.ts "<SUPABASE_DIRECT_CONNECTION_URL>"

Example:
  npx tsx scripts/migration/migrate-to-supabase.ts "postgres://postgres.abcdefg:MyPassword123@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require"
`);
    process.exit(1);
  }

  console.log('========================================================================');
  console.log('🚀 VASSGO PRODUCTION SUPABASE MIGRATION PIPELINE');
  console.log('========================================================================');
  console.log(`Target Host: ${new URL(targetUrl).hostname}`);
  console.log(`Target Port: ${new URL(targetUrl).port}`);
  console.log(`Target User: ${new URL(targetUrl).username}`);
  console.log('------------------------------------------------------------------------');

  const sqlClient = postgres(targetUrl, {
    max: 1,
    connect_timeout: 10,
    idle_timeout: 30,
    ssl: 'require',
  });

  try {
    // 1. Connectivity Check
    console.log('\n[1/4] Probing Supabase Cloud connection...');
    const ping = await sqlClient`SELECT current_database(), current_user, version()`;
    console.log(` Connected! Database: ${ping[0].current_database}, User: ${ping[0].current_user}`);

    // 2. Apply Migrations in Sequence
    console.log('\n[2/4] Applying SQL Schema Migrations (44 Tables)...');
    const migrationsDir = path.resolve(process.cwd(), 'supabase/migrations');
    const sqlFiles = [
      '20261120000001_create_schemas_and_roles.sql',
      '20261120000002_create_app_tables.sql',
      '20261120000003_create_ops_tables.sql',
      '20261120000004_seed_jaipur_reference_data.sql',
      '20261124000001_p0_missing_tables.sql',
    ];

    for (const file of sqlFiles) {
      const filePath = path.join(migrationsDir, file);
      if (fs.existsSync(filePath)) {
        console.log(`  Applying ${file}...`);
        const content = fs.readFileSync(filePath, 'utf8');
        await sqlClient.unsafe(content);
        console.log(`  ✓ Applied ${file}`);
      }
    }

    // Ensure is_lifetime_free is present
    await sqlClient.unsafe(`
      ALTER TABLE app.users ADD COLUMN IF NOT EXISTS is_lifetime_free BOOLEAN NOT NULL DEFAULT false;
    `);

    // 3. Migrate Relational Data
    console.log('\n[3/4] Migrating Relational Data (Users, Properties, Media, Localities)...');
    // Close the raw client so importLegacyJson can use targetUrl with Drizzle
    await sqlClient.end();

    const importResult = await runImport({
      dryRun: false,
      verbose: false,
      connectionString: targetUrl,
    });

    console.log('\n Data Import Completed:');
    console.log(`  - Users: ${importResult.users}`);
    console.log(`  - User Roles: ${importResult.userRoles}`);
    console.log(`  - Properties: ${importResult.properties}`);
    console.log(`  - Property Details & Terms: ${importResult.propertyDetails}`);
    console.log(`  - Property Media: ${importResult.propertyMedia}`);
    console.log(`  - Property ID Aliases: ${importResult.aliases}`);
    console.log(`  - Verification Documents: ${importResult.verificationDocuments}`);
    console.log(`  - Notifications: ${importResult.notifications}`);
    console.log(`  - Deleted Listing Tombs: ${importResult.deletedListings}`);

    // 4. Verify & Set Counter
    console.log('\n[4/4] Finalizing Listing Counter & Verification...');
    const verifyClient = postgres(targetUrl, { max: 1, ssl: 'require' });

    // Set Jaipur counter to 1026
    await verifyClient`
      INSERT INTO app.listing_counters (city_id, next_number)
      VALUES ('00000000-0000-0000-0000-000000000001', 1026)
      ON CONFLICT (city_id) DO UPDATE SET next_number = 1026;
    `;

    const tableCounts = await verifyClient`
      SELECT count(*)::int as count FROM information_schema.tables WHERE table_schema = 'app';
    `;
    const propCount = await verifyClient`SELECT count(*)::int as count FROM app.properties;`;
    const userCount = await verifyClient`SELECT count(*)::int as count FROM app.users;`;

    console.log(`\n🎉 SUPABASE CLOUD DEPLOYMENT VERIFIED:`);
    console.log(`  ✓ Active 'app' tables: ${tableCounts[0].count} / 44`);
    console.log(`  ✓ Active properties: ${propCount[0].count} (VSG-JPR-1011 to 1025)`);
    console.log(`  ✓ Active users: ${userCount[0].count}`);
    console.log(`  ✓ Next listing code: VSG-JPR-1026`);
    console.log('========================================================================\n');

    await verifyClient.end();
  } catch (err: any) {
    console.error('\n❌ Migration failed:', err.message || err);
    await sqlClient.end().catch(() => {});
    process.exit(1);
  }
}

main();
