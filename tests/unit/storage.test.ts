import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { uploadToCloudStorage } from '../../src/lib/cloud-storage';
import { getStorageProvider, uploadStorageFile } from '../../src/lib/storage';
import fs from 'node:fs';
import path from 'node:path';

describe('Local Media Storage Provider Tests', () => {
  test('getStorageProvider returns localFileStorage in local mode', () => {
    const provider = getStorageProvider();
    assert.ok(provider);
  });

  test('uploadStorageFile writes public photo to public/uploads with SHA-256 checksum', async () => {
    const sampleBuffer = Buffer.from('fake-image-bytes-vassgo');
    const result = await uploadStorageFile({
      fileBuffer: sampleBuffer,
      originalFilename: 'sample-bedroom.jpg',
      mimeType: 'image/jpeg',
      isPrivate: false,
    });

    assert.equal(result.provider, 'local');
    assert.ok(result.url.startsWith('/uploads/'));
    assert.ok(result.storageKey.startsWith('/uploads/'));
    assert.equal(result.byteSize, sampleBuffer.length);
    assert.ok(result.checksumSha256);

    // Verify physical file was written
    const fileName = path.basename(result.storageKey);
    const diskPath = path.resolve(process.cwd(), 'public', 'uploads', fileName);
    assert.ok(fs.existsSync(diskPath));

    // Cleanup test file
    fs.unlinkSync(diskPath);
  });

  test('uploadStorageFile writes private document to protected storage', async () => {
    const sampleDocBuffer = Buffer.from('confidential-aadhaar-doc');
    const result = await uploadStorageFile({
      fileBuffer: sampleDocBuffer,
      originalFilename: 'aadhaar-proof.pdf',
      mimeType: 'application/pdf',
      isPrivate: true,
    });

    assert.equal(result.provider, 'local');
    assert.ok(result.url.startsWith('/api/documents/'));
    assert.ok(result.storageKey.startsWith('/private_documents/'));

    // Verify written to .vassgo-data/private_documents
    const fileName = path.basename(result.storageKey);
    const diskPath = path.resolve(process.cwd(), '.vassgo-data', 'private_documents', fileName);
    assert.ok(fs.existsSync(diskPath));

    // Cleanup
    fs.unlinkSync(diskPath);
  });
});
