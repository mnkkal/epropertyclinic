import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { backupEngine } from '../../src/lib/backup/engine';
import { closeDb } from '../../src/lib/db/client';
import fs from 'node:fs';
import path from 'node:path';

describe('Plan 2 Backup & Restore Engine Integration Tests', () => {
  after(async () => {
    await closeDb();
  });

  let createdRunId: string = '';

  test('createBackup exports consistent encrypted snapshot and manifest with SHA-256 checksums', async () => {
    const backup = await backupEngine.createBackup({ scope: 'database_only' });

    assert.ok(backup.runId);
    assert.equal(backup.status, 'COMPLETE');
    assert.ok(backup.recordsCount >= 50);
    assert.ok(backup.totalBytes > 0);
    assert.ok(backup.manifestSha256);
    assert.ok(backup.artifactPath);

    // Verify artifact files on disk
    const manifestPath = path.join(backup.artifactPath, 'manifest.json');
    const encPath = path.join(backup.artifactPath, 'data.enc');

    assert.ok(fs.existsSync(manifestPath), 'manifest.json must exist');
    assert.ok(fs.existsSync(encPath), 'data.enc must exist');

    createdRunId = backup.runId;
  });

  test('validateAndPreviewRestore verifies artifact integrity and previews restore items', async () => {
    assert.ok(createdRunId);

    const preview = await backupEngine.validateAndPreviewRestore({
      sourceRunId: createdRunId,
      mode: 'missing_records_only',
      requestedBy: 'usr-adm-001',
    });

    assert.equal(preview.status, 'PREVIEW_READY');
    assert.ok(preview.restoreRunId);
    assert.ok(preview.recordsToRestore >= 50);
    assert.ok(preview.items.length > 0);
  });

  test('tamper detection: modified encrypted file fails validation with INVALID_CHECKSUM', async () => {
    assert.ok(createdRunId);

    const envBackupDir = path.resolve(process.cwd(), '.vassgo-local-backups', createdRunId);
    const encPath = path.join(envBackupDir, 'data.enc');
    const originalBytes = fs.readFileSync(encPath);

    try {
      // Intentionally tamper with 1 byte of ciphertext
      const tamperedBytes = Buffer.from(originalBytes);
      tamperedBytes[10] = (tamperedBytes[10] + 1) % 256;
      fs.writeFileSync(encPath, tamperedBytes);

      const preview = await backupEngine.validateAndPreviewRestore({
        sourceRunId: createdRunId,
        mode: 'missing_records_only',
        requestedBy: 'usr-adm-001',
      });

      assert.equal(preview.status, 'INVALID_CHECKSUM', 'Tampered artifact must be rejected');
    } finally {
      // Restore original bytes
      fs.writeFileSync(encPath, originalBytes);
    }
  });

  test('executeRestore executes restore run and updates status', async () => {
    assert.ok(createdRunId);

    // Staged preview first
    const preview = await backupEngine.validateAndPreviewRestore({
      sourceRunId: createdRunId,
      mode: 'missing_records_only',
      requestedBy: 'usr-adm-001',
    });
    assert.equal(preview.status, 'PREVIEW_READY');

    // Apply restore
    const restoreResult = await backupEngine.executeRestore(preview.restoreRunId);
    assert.ok(restoreResult.success);
    assert.ok(restoreResult.recordsRestored >= 50);
  });
});
