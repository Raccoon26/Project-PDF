import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PDFDocument, PDFHexString, PDFName } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { pdfPassword } from '@pdf/pdf-core';
import { parseCompressionPdf } from '../../packages/mutation/src/compression-parser';
import {
  readMetadata,
  rewriteMetadata,
  verifyMetadata,
} from '../../packages/mutation/src/security-metadata';
import {
  checkSingleRevision,
  inspectProtection,
  requirePrivateMetadata,
  verifyPreservation,
} from '../../packages/mutation/src/security-structure';
import {
  parseXmp,
  updateXmp,
  xmpMetadata,
} from '../../packages/mutation/src/security-xmp';

const name = PDFName.of;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const packet = `<r:RDF xmlns:r="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:d="http://purl.org/dc/elements/1.1/" xmlns:p="http://ns.adobe.com/pdf/1.3/" xmlns:t="urn:fixture:custom">
  <r:Description p:Author="SyntheticPreviousAuthor" t:kept="fixture reference">
    <d:creator><r:Seq><r:li>SyntheticPreviousAuthor</r:li></r:Seq></d:creator><t:retained>Independent value</t:retained>
  </r:Description>
</r:RDF>`;

describe('local document metadata and security policy', () => {
  it('validates UTF-8 byte length without trimming supported passwords', () => {
    expect(decoder.decode(pdfPassword(' 한국語 Test! '))).toBe(
      ' 한국語 Test! ',
    );
    expect(pdfPassword('🐱'.repeat(31) + 'abc')).toHaveLength(127);
    for (const password of [
      '\uD800',
      'line\nfeed',
      '\0',
      '界'.repeat(43),
      'x'.repeat(128),
    ])
      expect(() => pdfPassword(password)).toThrow('invalid-password');
  });

  it('removes duplicate RDF attributes and nodes by namespace and preserves unrelated metadata', () => {
    const root = parseXmp(encoder.encode(packet));
    expect(xmpMetadata(root)).toMatchObject({
      author: 'SyntheticPreviousAuthor',
    });
    const output = updateXmp(root, {
      author: null,
      title: '日本語 한국어 & PDF',
    });
    expect(xmpMetadata(parseXmp(output))).toEqual({
      title: '日本語 한국어 & PDF',
    });
    const xml = decoder.decode(output);
    expect(xml).not.toContain('SyntheticPreviousAuthor');
    expect(xml).toContain('fixture reference');
    expect(xml).toContain('Independent value');
  });

  it('rejects DTD, external entities and excessive nesting without resolving external resources', () => {
    for (const value of [
      `<!DOCTYPE r:RDF SYSTEM 'https://invalid.example/fixture'>${packet}`,
      `<!DOCTYPE r:RDF [<!ENTITY external SYSTEM 'file:///synthetic-secret'>]>${packet}`,
      '<?external action?>' + packet,
      packet.replace(
        'Independent value',
        '<t:n>'.repeat(40) + '</t:n>'.repeat(40),
      ),
    ])
      expect(() => parseXmp(encoder.encode(value))).toThrow('invalid-metadata');
  });

  it('removes selected or all metadata, prunes replaced objects and preserves the reachable document', async () => {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage();
    page.drawText('Synthetic unchanged page');
    const field = pdf.getForm().createTextField('fixture.reference');
    field.addToPage(page, { x: 30, y: 120, width: 130, height: 30 });
    field.setText('Sample reference');
    pdf.setAuthor('SyntheticPreviousAuthor');
    pdf.setTitle('Untouched title');
    pdf.catalog.set(
      name('Metadata'),
      pdf.context.register(
        pdf.context.stream(encoder.encode(packet), {
          Type: 'Metadata',
          Subtype: 'XML',
        }),
      ),
    );
    await pdf.attach(Uint8Array.from([70, 73, 88]), 'fixture.bin');
    const bytes = await pdf.save();
    const directory = await mkdtemp(join(tmpdir(), 'pdfneko-dev16-metadata-'));
    const input = join(directory, 'input.pdf'),
      result = join(directory, 'output.pdf');
    try {
      for (const change of [
        { kind: 'fields', values: { author: null } },
        { kind: 'clear-document-metadata' },
      ] as const) {
        const initial = await parseCompressionPdf(bytes, false);
        expect(inspectProtection(initial, bytes).protection).toBeUndefined();
        const { bytes: revised, expected } = await rewriteMetadata(
          initial,
          change,
        );
        await writeFile(input, revised);
        execFileSync('qpdf', [
          '--stream-data=preserve',
          '--object-streams=disable',
          input,
          result,
        ]);
        execFileSync('qpdf', ['--check', result]);
        const saved = await readFile(result);
        expect(checkSingleRevision(saved)).toBe(true);
        expect(saved.includes(Buffer.from('SyntheticPreviousAuthor'))).toBe(
          false,
        );
        expect(saved.toString('latin1').toUpperCase()).not.toContain(
          PDFHexString.fromText('SyntheticPreviousAuthor')
            .toString()
            .toUpperCase(),
        );
        const loaded = await parseCompressionPdf(saved, false);
        verifyMetadata(loaded, expected);
        verifyPreservation(initial, loaded, false);
        expect(readMetadata(loaded).metadata.title).toBe(
          change.kind === 'fields' ? 'Untouched title' : undefined,
        );
        const independent = await PDFDocument.load(saved, {
          updateMetadata: false,
        });
        expect(
          independent.getForm().getTextField('fixture.reference').getText(),
        ).toBe('Sample reference');
        expect(
          execFileSync('pdftotext', [result, '-'], { encoding: 'utf8' }),
        ).toContain('Synthetic unchanged page');
      }
    } finally {
      await rm(input, { force: true });
      await rm(result, { force: true });
      await rmdir(directory);
    }
  });

  it('rejects unsafe dates and metadata shared with other reachable objects', async () => {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage();
    const ref = pdf.context.register(
      pdf.context.stream(encoder.encode(packet), {
        Type: 'Metadata',
        Subtype: 'XML',
      }),
    );
    page.node.set(name('Metadata'), ref);
    pdf.catalog.set(name('Metadata'), ref);
    const initial = await parseCompressionPdf(await pdf.save(), false);
    const previous = initial.catalog.get(name('Metadata'));
    await expect(
      rewriteMetadata(initial, {
        kind: 'fields',
        values: { created: '2026-02-30T09:00:00Z' },
      }),
    ).rejects.toThrow('invalid-metadata');
    await rewriteMetadata(initial, { kind: 'clear-document-metadata' });
    expect(() => requirePrivateMetadata(initial, previous, undefined)).toThrow(
      'unsupported-feature',
    );
  });
});
