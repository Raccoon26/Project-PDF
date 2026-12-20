import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { PDFDocument, PDFRawStream, decodePDFRawStream } from 'pdf-lib';

const evidence = resolve(process.argv[2]);
const fold = (value) => value.replace(/\s/gu, '');
const utf16 = (hex) =>
  String.fromCharCode(
    ...hex.match(/.{4}/gu).map((value) => parseInt(value, 16)),
  );

// Read the actual encoded text streams, including unreachable indirect streams.
// A ToUnicode table may retain individual glyph mappings after redaction.
// The original encoded phrase and obsolete revisions must be absent.
async function inspect(path, term) {
  const bytes = await readFile(path);
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  const streams = [];
  for (const [, object] of pdf.context.enumerateIndirectObjects()) {
    if (object instanceof PDFRawStream) {
      const source = Buffer.from(decodePDFRawStream(object).decode()).toString(
        'latin1',
      );
      if (source.includes('begincmap') || /\bBT\s/u.test(source))
        streams.push(source);
    }
  }
  const maps = streams
    .filter((stream) => stream.includes('/CMapName /PDFNekoOCR'))
    .map((stream) => {
      const map = new Map();
      for (const block of stream.matchAll(/beginbfchar([\s\S]+?)endbfchar/gu)) {
        for (const [, key, value] of block[1].matchAll(
          /<([0-9a-f]{4})>\s*<([0-9a-f]+)>/giu,
        ))
          map.set(key.toUpperCase(), utf16(value));
      }
      return map;
    });
  const programs = streams.filter(
    (stream) => /\bBT\s/u.test(stream) && !stream.includes('begincmap'),
  );
  const found = [];
  for (const map of maps) {
    for (const program of programs) {
      const pieces = Array.from(
        program.matchAll(/<([0-9a-f]+)>\s*Tj|\[([\s\S]*?)\]\s*TJ/giu),
        (entry) =>
          entry[1]
            ? [entry[1]]
            : Array.from(
                entry[2].matchAll(/<([0-9a-f]+)>/giu),
                (match) => match[1],
              ),
      ).flat();
      const decoded = pieces
        .map((piece) =>
          (piece.match(/.{4}/gu) ?? [])
            .map((cid) => map.get(cid.toUpperCase()) ?? '\ufffd')
            .join(''),
        )
        .join('');
      if (fold(decoded).includes(fold(term)))
        found.push({ encodedTextOperators: pieces.length });
    }
  }
  return {
    maps: maps.length,
    programs: programs.length,
    found,
    revisions: (bytes.toString('latin1').match(/\bstartxref\b/gu) ?? []).length,
  };
}

const report = [];
for (const [variant, term] of [
  ['table', 'SECRET'],
  ['columns', 'Alpha evidence'],
  ['mixed', 'Archive notice 2026'],
]) {
  const source = await inspect(
    join(evidence, `${variant}-searchable.pdf`),
    term,
  );
  const redacted = await inspect(
    join(evidence, `${variant}-redacted.pdf`),
    term,
  );
  assert.ok(
    source.found.length > 0,
    `${variant}: source CID phrase was not identified`,
  );
  assert.equal(redacted.found.length, 0, `${variant}: old CID phrase remains`);
  assert.equal(redacted.revisions, 1, `${variant}: obsolete revisions remain`);
  report.push({ variant, term, source, redacted });
}
await writeFile(
  join(evidence, 'object-proof.json'),
  JSON.stringify(report, null, 2),
);
console.log(JSON.stringify(report));
