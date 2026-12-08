import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";

test("migrations: apply all ordered SQL migrations cleanly on real PostgreSQL", async () => {
  const db = new PGlite();

  const migrationsDir = path.join(process.cwd(), "supabase", "migrations");
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  assert.equal(files.length >= 4, true, "Must have at least 4 migration files");

  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
    await db.exec(sql);
  }

  // Verify app schema tables
  const tablesRes = await db.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'app' ORDER BY table_name;`
  );
  const tableNames = tablesRes.rows.map((r) => r.table_name);

  assert.equal(tableNames.includes("properties"), true);
  assert.equal(tableNames.includes("users"), true);
  assert.equal(tableNames.includes("property_media"), true);
  assert.equal(tableNames.includes("property_addresses"), true);
  assert.equal(tableNames.includes("property_details"), true);
  assert.equal(tableNames.includes("property_terms"), true);
  assert.equal(tableNames.includes("verification_documents"), true);
  assert.equal(tableNames.includes("listing_drafts"), true);
  assert.equal(tableNames.includes("request_idempotency"), true);

  // Verify ops schema tables
  const opsRes = await db.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'ops' ORDER BY table_name;`
  );
  const opsTableNames = opsRes.rows.map((r) => r.table_name);
  assert.equal(opsTableNames.includes("backup_runs"), true);
  assert.equal(opsTableNames.includes("backup_artifacts"), true);
  assert.equal(opsTableNames.includes("system_write_gate"), true);

  // Verify seeded Jaipur localities
  const locRes = await db.query<{ count: string }>(
    `SELECT count(*)::text as count FROM app.localities;`
  );
  assert.equal(parseInt(locRes.rows[0].count, 10) >= 20, true, "At least 20 Jaipur localities seeded");

  // Verify Section 11 Deferrable order constraint on property_media
  const constraintRes = await db.query<{ conname: string; condeferrable: boolean; condeferred: boolean }>(
    `SELECT conname, condeferrable, condeferred
     FROM pg_constraint
     WHERE conname = 'property_media_order_uq';`
  );
  assert.equal(constraintRes.rows.length, 1);
  assert.equal(constraintRes.rows[0].condeferrable, true, "Constraint must be DEFERRABLE");
  assert.equal(constraintRes.rows[0].condeferred, true, "Constraint must be INITIALLY DEFERRED");
});
