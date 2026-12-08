import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { executeImport } from '../../scripts/migration/import-legacy-json';
import { getDb, closeDb, schema } from '../../src/lib/db/client';
import { eq } from 'drizzle-orm';

describe('Legacy JSON Migration Integration Tests', () => {
  after(async () => {
    await closeDb();
  });

  test('dry-run simulation validates data integrity without persisting', async () => {
    const dryRunResult = await executeImport({ isDryRun: true });
    assert.equal(dryRunResult.users, 65);
    assert.equal(dryRunResult.properties, 14);
    assert.equal(dryRunResult.propertyAddresses, 14);
    assert.equal(dryRunResult.propertyDetails, 14);
    assert.equal(dryRunResult.propertyTerms, 14);
    assert.equal(dryRunResult.propertyMedia, 88);
    assert.equal(dryRunResult.verificationDocuments, 1);
    assert.equal(dryRunResult.callbacks, 2);
  });

  test('local import executes atomically and persists relational graph', async () => {
    const importResult = await executeImport({ isDryRun: false });
    assert.equal(importResult.properties, 14);

    const db = await getDb();

    // Verify active legacy listing codes exist in aliases
    const aliases = await db.select().from(schema.propertyIdAliases);
    assert.ok(aliases.length >= 14);
    const legacyIds = new Set(aliases.map((a: any) => a.legacyId));
    assert.ok(legacyIds.has('VSG-JPR-1011'));
    assert.ok(legacyIds.has('VSG-JPR-1015'));
    assert.ok(legacyIds.has('VSG-JPR-1025'));

    // Verify properties joined with addresses, details, and media
    const allProps = await db.select().from(schema.properties);
    assert.equal(allProps.length, 14);

    for (const prop of allProps) {
      const addr = await db.select().from(schema.propertyAddresses).where(eq(schema.propertyAddresses.propertyId, prop.id));
      assert.equal(addr.length, 1, `Property ${prop.listingCode} missing address`);
      assert.ok(addr[0].fullAddress);

      const details = await db.select().from(schema.propertyDetails).where(eq(schema.propertyDetails.propertyId, prop.id));
      assert.equal(details.length, 1, `Property ${prop.listingCode} missing details`);
      assert.ok(details[0].bhk >= 0);

      const terms = await db.select().from(schema.propertyTerms).where(eq(schema.propertyTerms.propertyId, prop.id));
      assert.equal(terms.length, 1, `Property ${prop.listingCode} missing terms`);
      assert.ok(Number(terms[0].rent) > 0);
    }

    // Verify audit event written
    const auditLogs = await db.select().from(schema.auditEvents).where(eq(schema.auditEvents.entityType, 'migration'));
    assert.ok(auditLogs.length >= 1);
    assert.equal(auditLogs[0].action, 'import_complete');
  });

  test('import is idempotent on repeated execution', async () => {
    // Second execution should succeed without duplicate key errors
    const rerunResult = await executeImport({ isDryRun: false });
    assert.equal(rerunResult.properties, 14);

    const db = await getDb();
    const allProps = await db.select().from(schema.properties);
    assert.equal(allProps.length, 14, 'Properties count should remain exactly 14 after rerun');
  });
});
