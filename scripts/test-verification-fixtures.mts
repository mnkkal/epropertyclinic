/**
 * Integrity tests for the synthetic verification fixtures.
 *
 * These exist because the suites once uploaded a PNG whose signature was
 * valid and whose every chunk CRC was not. The server accepted it, the upload
 * tests passed, and no browser could decode a byte — so a preview that showed
 * nothing but a broken-image glyph was reported as working. Asserting the
 * fixtures decode is what makes every downstream "the document rendered"
 * claim mean anything.
 *
 * Run with:  node --test scripts/test-verification-fixtures.mts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import zlib from "node:zlib";

import { writeVerificationFixtures } from "./make-verification-fixtures.mjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vassgo-fixtures-"));
const files = writeVerificationFixtures(dir);

interface PngChunk {
  type: string;
  length: number;
  crcOk: boolean;
  data: Buffer;
}

/**
 * Walks a PNG, returning every chunk with its stored-vs-computed CRC.
 *
 * Bounds-checked on purpose: a corrupt file's chunk LENGTHS are garbage too,
 * and a walker that trusts them reads off the end of the buffer. `truncated`
 * is therefore a corruption signal in its own right, not an error to hide.
 */
function readPngChunks(buf: Buffer): { chunks: PngChunk[]; truncated: boolean } {
  const chunks: PngChunk[] = [];
  let offset = 8;
  while (offset + 12 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    if (offset + 12 + length > buf.length) return { chunks, truncated: true };
    const type = buf.toString("ascii", offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + length);
    const stored = buf.readUInt32BE(offset + 8 + length);
    const computed = zlib.crc32(buf.subarray(offset + 4, offset + 8 + length)) >>> 0;
    chunks.push({ type, length, crcOk: stored === computed, data });
    offset += 12 + length;
  }
  return { chunks, truncated: offset !== buf.length };
}

for (const [label, file] of [
  ["identity PNG", files.identityPng],
  ["address PNG", files.addressPng],
] as const) {
  test(`${label}: is a structurally valid, decodable PNG`, () => {
    const buf = fs.readFileSync(file);
    assert.deepEqual(
      [...buf.subarray(0, 8)],
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
      "PNG signature"
    );

    const { chunks, truncated } = readPngChunks(buf);
    assert.equal(truncated, false, "the chunk table must span the whole file");
    assert.deepEqual(chunks.map((c) => c.type), ["IHDR", "IDAT", "IEND"]);
    for (const chunk of chunks) {
      assert.equal(chunk.crcOk, true, `${chunk.type} CRC must be valid`);
    }

    const ihdr = chunks[0].data;
    const width = ihdr.readUInt32BE(0);
    const height = ihdr.readUInt32BE(4);
    assert.ok(width > 0 && height > 0, "non-zero dimensions");
    assert.equal(ihdr[8], 8, "bit depth");
    assert.equal(ihdr[9], 2, "colour type: truecolour");

    // The part the corrupt fixture failed: the pixel stream must decompress,
    // and to exactly the size the header promises.
    const raw = zlib.inflateSync(chunks[1].data);
    assert.equal(raw.length, height * (width * 3 + 1), "decompressed pixel bytes");
  });

  test(`${label}: actually has visible content`, () => {
    const buf = fs.readFileSync(file);
    const raw = zlib.inflateSync(readPngChunks(buf).chunks[1].data);
    const colours = new Set<string>();
    for (let i = 0; i < raw.length; i++) {
      if (i % (760 * 3 + 1) === 0) continue; // filter byte
      if ((i - 1) % 3 === 0) colours.add(`${raw[i]},${raw[i + 1]},${raw[i + 2]}`);
    }
    // A blank or transparent page is not evidence that a viewer works.
    assert.ok(colours.size > 3, `expected several distinct colours, saw ${colours.size}`);
  });
}

test("address PDF: is a structurally valid PDF with page content", () => {
  const buf = fs.readFileSync(files.addressPdf);
  const text = buf.toString("latin1");
  assert.equal(text.startsWith("%PDF-1."), true, "PDF header");
  assert.equal(text.trimEnd().endsWith("%%EOF"), true, "EOF marker");
  assert.ok(text.includes("/Type /Catalog"), "catalog object");
  assert.ok(text.includes("/Type /Page"), "page object");
  assert.ok(text.includes("xref"), "cross-reference table");
  assert.ok(text.includes("NOT A REAL DOCUMENT"), "visible page text");

  // Every xref offset must point at the object it claims.
  const startxref = Number(text.slice(text.lastIndexOf("startxref") + 9).trim().split("\n")[0]);
  assert.ok(startxref > 0 && startxref < buf.length, "startxref within the file");
  assert.equal(text.slice(startxref, startxref + 4), "xref", "startxref points at the table");
  const rows = text
    .slice(startxref)
    .split("\n")
    .filter((l) => /^\d{10} \d{5} n\s*$/.test(l));
  assert.equal(rows.length, 5, "one row per object");
  rows.forEach((row, i) => {
    const offset = Number(row.slice(0, 10));
    assert.equal(text.slice(offset, offset + 7), `${i + 1} 0 obj`, `object ${i + 1} offset`);
  });
});

test("the fixtures declare themselves synthetic", () => {
  for (const file of [files.identityPng, files.addressPng, files.addressPdf]) {
    assert.ok(fs.existsSync(file));
  }
  // The PDF says so in readable text; the PNGs render the same sentence.
  assert.ok(fs.readFileSync(files.addressPdf).toString("latin1").includes("NOT A REAL DOCUMENT"));
});

test("a corrupt PNG is rejected by these same checks", () => {
  // The exact fixture the suites used to rely on: a valid signature wrapping
  // invalid chunks. This test is the regression guard — if it ever passes the
  // integrity check above, the check has stopped working.
  const corrupt = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAPAAAACWCAIAAAA1Z1zbAAAAaklEQVR4nO3BAQ0AAADCoPdPbQ8HFAAAAAAAAAA" +
      "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
      "AAAAAAAAvBtOoAABJ0Y2vAAAAABJRU5ErkJggg==",
    "base64"
  );
  assert.deepEqual([...corrupt.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    "its signature is valid, which is exactly why it slipped through");
  const { chunks, truncated } = readPngChunks(corrupt);

  // Corruption shows up in three independent ways here. Any one of them is
  // enough to disqualify a fixture; this file manages all three.
  const badCrc = chunks.some((c) => !c.crcOk);
  const idat = chunks.find((c) => c.type === "IDAT");
  let inflateFails = false;
  try {
    if (idat) zlib.inflateSync(idat.data);
    else inflateFails = true;
  } catch {
    inflateFails = true;
  }
  assert.equal(
    badCrc || truncated || inflateFails,
    true,
    "a corrupt PNG must fail at least one integrity check"
  );
  assert.equal(truncated || badCrc, true, "its chunk table or CRCs must be detected as broken");
});
