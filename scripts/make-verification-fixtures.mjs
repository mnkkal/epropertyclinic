/**
 * Builds the SYNTHETIC verification documents the test suites upload.
 *
 * Written by hand, with no dependency, for one reason: the suites previously
 * used a hard-coded base64 PNG whose chunk CRCs and zlib checksum were all
 * invalid. Every upload test still passed — the server accepts it, because its
 * signature is a real PNG signature — while no browser could decode a byte of
 * it. A file that cannot be decoded is not evidence that a viewer works, so
 * the fixtures are generated here and their integrity is asserted by
 * `test-verification-fixtures.mts` before anything relies on them.
 *
 * Nothing here resembles a real document: the pages say so in their own text.
 *
 *   node scripts/make-verification-fixtures.mjs <output-dir>
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

/** A 5x7 bitmap font — only the characters the synthetic pages below use. */
const FONT = {
  A:["01110","10001","10001","11111","10001","10001","10001"],
  B:["11110","10001","10001","11110","10001","10001","11110"],
  C:["01110","10001","10000","10000","10000","10001","01110"],
  D:["11110","10001","10001","10001","10001","10001","11110"],
  E:["11111","10000","10000","11110","10000","10000","11111"],
  F:["11111","10000","10000","11110","10000","10000","10000"],
  G:["01110","10001","10000","10111","10001","10001","01111"],
  H:["10001","10001","10001","11111","10001","10001","10001"],
  I:["11111","00100","00100","00100","00100","00100","11111"],
  J:["00111","00010","00010","00010","00010","10010","01100"],
  K:["10001","10010","10100","11000","10100","10010","10001"],
  L:["10000","10000","10000","10000","10000","10000","11111"],
  M:["10001","11011","10101","10101","10001","10001","10001"],
  N:["10001","11001","10101","10011","10001","10001","10001"],
  O:["01110","10001","10001","10001","10001","10001","01110"],
  P:["11110","10001","10001","11110","10000","10000","10000"],
  Q:["01110","10001","10001","10001","10101","10010","01101"],
  R:["11110","10001","10001","11110","10100","10010","10001"],
  S:["01111","10000","10000","01110","00001","00001","11110"],
  T:["11111","00100","00100","00100","00100","00100","00100"],
  U:["10001","10001","10001","10001","10001","10001","01110"],
  V:["10001","10001","10001","10001","10001","01010","00100"],
  W:["10001","10001","10001","10101","10101","11011","10001"],
  X:["10001","01010","00100","00100","00100","01010","10001"],
  Y:["10001","01010","00100","00100","00100","00100","00100"],
  Z:["11111","00001","00010","00100","01000","10000","11111"],
  0:["01110","10001","10011","10101","11001","10001","01110"],
  1:["00100","01100","00100","00100","00100","00100","01110"],
  2:["01110","10001","00001","00110","01000","10000","11111"],
  3:["11110","00001","00001","01110","00001","00001","11110"],
  4:["00010","00110","01010","10010","11111","00010","00010"],
  5:["11111","10000","11110","00001","00001","10001","01110"],
  6:["01110","10000","11110","10001","10001","10001","01110"],
  7:["11111","00001","00010","00100","01000","01000","01000"],
  8:["01110","10001","10001","01110","10001","10001","01110"],
  9:["01110","10001","10001","01111","00001","00001","01110"],
  " ":["00000","00000","00000","00000","00000","00000","00000"],
  "-":["00000","00000","00000","11111","00000","00000","00000"],
  ":":["00000","01100","01100","00000","01100","01100","00000"],
  ".":["00000","00000","00000","00000","00000","01100","01100"],
};

const CREAM = [253, 249, 242];
const INK = [44, 29, 24];
const BROWN = [184, 74, 42];
const GREEN = [27, 67, 50];

class Canvas {
  constructor(w, h, bg) {
    this.w = w;
    this.h = h;
    this.px = Array.from({ length: h }, () => Array.from({ length: w }, () => bg));
  }
  rect(x, y, w, h, colour) {
    for (let yy = Math.max(0, y); yy < Math.min(this.h, y + h); yy++) {
      for (let xx = Math.max(0, x); xx < Math.min(this.w, x + w); xx++) this.px[yy][xx] = colour;
    }
  }
  text(x, y, value, colour, size = 3) {
    let cursor = x;
    for (const ch of value.toUpperCase()) {
      const glyph = FONT[ch] || FONT[" "];
      glyph.forEach((row, ry) => {
        [...row].forEach((bit, rx) => {
          if (bit === "1") this.rect(cursor + rx * size, y + ry * size, size, size, colour);
        });
      });
      cursor += (glyph[0].length + 1) * size;
    }
  }
  /** A real PNG: correct chunk CRCs and a correct zlib stream. */
  toPng() {
    const rows = [];
    for (const row of this.px) {
      rows.push(Buffer.from([0]));                       // filter byte: none
      rows.push(Buffer.from(row.flat()));
    }
    const chunk = (type, data) => {
      const head = Buffer.alloc(4);
      head.writeUInt32BE(data.length, 0);
      const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
      const crc = Buffer.alloc(4);
      crc.writeUInt32BE(zlib.crc32 ? zlib.crc32(body) >>> 0 : crc32(body), 0);
      return Buffer.concat([head, body, crc]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.w, 0);
    ihdr.writeUInt32BE(this.h, 4);
    ihdr[8] = 8;   // bit depth
    ihdr[9] = 2;   // colour type: truecolour RGB
    return Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk("IHDR", ihdr),
      chunk("IDAT", zlib.deflateSync(Buffer.concat(rows), { level: 9 })),
      chunk("IEND", Buffer.alloc(0)),
    ]);
  }
}

/** CRC-32, for Node versions without `zlib.crc32`. */
let TABLE = null;
function crc32(buf) {
  if (!TABLE) {
    TABLE = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      TABLE[n] = c;
    }
  }
  let c = 0xffffffff;
  for (const byte of buf) c = TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function page(title, lines, accent) {
  const c = new Canvas(760, 480, CREAM);
  c.rect(0, 0, 760, 480, accent);
  c.rect(8, 8, 744, 464, CREAM);
  c.rect(8, 8, 744, 74, accent);
  c.text(28, 30, title, CREAM, 4);
  let y = 120;
  for (const line of lines) {
    c.text(28, y, line, INK, 3);
    y += 44;
  }
  c.rect(28, 400, 300, 10, GREEN);
  c.rect(28, 424, 190, 10, BROWN);
  return c.toPng();
}

/** A minimal one-page PDF with real, selectable text. */
function pdf(title, lines) {
  const ops = [`BT /F1 22 Tf 60 700 Td (${title}) Tj ET`];
  let y = 650;
  for (const line of lines) {
    ops.push(`BT /F1 14 Tf 60 ${y} Td (${line}) Tj ET`);
    y -= 30;
  }
  ops.push("2 w 60 600 m 420 600 l S");
  const stream = Buffer.from(ops.join("\n"));
  const objects = [
    Buffer.from("<< /Type /Catalog /Pages 2 0 R >>"),
    Buffer.from("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"),
    Buffer.from(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] " +
        "/Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>"
    ),
    Buffer.concat([
      Buffer.from(`<< /Length ${stream.length} >>\nstream\n`),
      stream,
      Buffer.from("\nendstream"),
    ]),
    Buffer.from("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"),
  ];
  let out = Buffer.from("%PDF-1.4\n");
  const offsets = [];
  objects.forEach((obj, i) => {
    offsets.push(out.length);
    out = Buffer.concat([out, Buffer.from(`${i + 1} 0 obj\n`), obj, Buffer.from("\nendobj\n")]);
  });
  const xref = out.length;
  let table = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) table += `${String(off).padStart(10, "0")} 00000 n \n`;
  return Buffer.concat([
    out,
    Buffer.from(table),
    Buffer.from(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`),
  ]);
}

export function writeVerificationFixtures(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const files = {
    identityPng: path.join(dir, "synthetic-identity.png"),
    addressPng: path.join(dir, "synthetic-address.png"),
    addressPdf: path.join(dir, "synthetic-address.pdf"),
  };
  fs.writeFileSync(
    files.identityPng,
    page("SYNTHETIC VOTER ID", ["NOT A REAL DOCUMENT", "NAME: SYNTHETIC OWNER", "ID: TESTONLY-0001", "ISSUED: JAIPUR 2026"], BROWN)
  );
  fs.writeFileSync(
    files.addressPng,
    page("SYNTHETIC TAX RECEIPT", ["NOT A REAL DOCUMENT", "PROPERTY: SYNTHETIC FLAT 101", "RECEIPT: TESTONLY-0002", "AREA: MANSAROVAR JAIPUR"], GREEN)
  );
  fs.writeFileSync(
    files.addressPdf,
    pdf("SYNTHETIC TAX RECEIPT", ["NOT A REAL DOCUMENT", "PROPERTY: SYNTHETIC FLAT 101", "RECEIPT NO: TESTONLY-0003", "MANSAROVAR, JAIPUR"])
  );
  return files;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2] || "./.verification-fixtures";
  const files = writeVerificationFixtures(dir);
  console.log(Object.values(files).join("\n"));
}
