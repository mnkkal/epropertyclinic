import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";

test("photo-ordering: deferrable order constraint allows atomic 0<->1 swap", async () => {
  const db = new PGlite();

  // Apply migrations
  const migrationsDir = path.join(process.cwd(), "supabase", "migrations");
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    await db.exec(fs.readFileSync(path.join(migrationsDir, file), "utf8"));
  }

  // 1. Create User
  const userRes = await db.query<{ id: string }>(
    `INSERT INTO app.users (name, phone, account_status) 
     VALUES ('Test Landlord', '+919999900000', 'active') 
     RETURNING id;`
  );
  const userId = userRes.rows[0].id;

  // 2. Create Property
  const propRes = await db.query<{ id: string }>(
    `INSERT INTO app.properties (listing_code, slug, landlord_id, title)
     VALUES ('VSG-TEST-01', 'vsg-test-01', $1, 'Test Property')
     RETURNING id;`,
    [userId]
  );
  const propertyId = propRes.rows[0].id;

  // 3. Create Media Assets
  const asset1 = (await db.query<{ id: string }>(
    `INSERT INTO app.media_assets (purpose, filename, mime_type, byte_size) VALUES ('property_photo', 'p1.jpg', 'image/jpeg', 1000) RETURNING id;`
  )).rows[0].id;

  const asset2 = (await db.query<{ id: string }>(
    `INSERT INTO app.media_assets (purpose, filename, mime_type, byte_size) VALUES ('property_photo', 'p2.jpg', 'image/jpeg', 2000) RETURNING id;`
  )).rows[0].id;

  // 4. Attach media: asset1 at sort_order 0, asset2 at sort_order 1
  await db.query(
    `INSERT INTO app.property_media (property_id, asset_id, sort_order) VALUES ($1, $2, 0);`,
    [propertyId, asset1]
  );
  await db.query(
    `INSERT INTO app.property_media (property_id, asset_id, sort_order) VALUES ($1, $2, 1);`,
    [propertyId, asset2]
  );

  // 5. Test 0 <-> 1 swap in a single transaction:
  // With DEFERRED constraint, intermediate identical sort_orders do not fail immediately.
  await db.exec("BEGIN;");
  await db.query(
    `UPDATE app.property_media SET sort_order = 1 WHERE property_id = $1 AND asset_id = $2;`,
    [propertyId, asset1]
  );
  await db.query(
    `UPDATE app.property_media SET sort_order = 0 WHERE property_id = $1 AND asset_id = $2;`,
    [propertyId, asset2]
  );
  await db.exec("COMMIT;");

  // Verify swapped positions
  const swapped = await db.query<{ asset_id: string; sort_order: number }>(
    `SELECT asset_id, sort_order FROM app.property_media WHERE property_id = $1 ORDER BY sort_order;`,
    [propertyId]
  );
  assert.equal(swapped.rows[0].asset_id, asset2);
  assert.equal(swapped.rows[0].sort_order, 0);
  assert.equal(swapped.rows[1].asset_id, asset1);
  assert.equal(swapped.rows[1].sort_order, 1);

  // 6. Test duplicate final order fails atomically on COMMIT
  await db.exec("BEGIN;");
  await db.query(
    `UPDATE app.property_media SET sort_order = 0 WHERE property_id = $1 AND asset_id = $2;`,
    [propertyId, asset1]
  );
  // Both are at sort_order 0 now. Commit must fail.
  await assert.rejects(async () => {
    await db.exec("COMMIT;");
  });
});
