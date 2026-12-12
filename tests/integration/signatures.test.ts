import { readFile } from 'node:fs/promises';
import { PDFDocument, PDFName, PDFRawStream, degrees } from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import {
  defaultTextStyle,
  fitSignatureInk,
  type Decoration,
  type LogicalPage,
} from '@pdf/pdf-core';
import { PageEditor } from '@pdf/viewer';
import { exportPages } from '../../packages/mutation/src/backend';
import { readDecorationGraph } from '../../packages/mutation/src/decoration-pdf';
import { inspectDigitalSignatures } from '../../packages/mutation/src/signature-inspection';
import { readPageGeometry } from '../../packages/mutation/src/page-geometry';

const fixtures = 'tests/fixtures/source/signatures';
const provide = (file: string) => readFile(`assets/fonts/${file}`);
const key = PDFName.of;
const logical: LogicalPage = {
  kind: 'source',
  sourceIndex: 0,
  id: '1',
  rotation: 0,
};
const fromLatin = (text: string) =>
  Uint8Array.from(Buffer.from(text, 'latin1'));
const inspect = async (bytes: Uint8Array<ArrayBuffer>) =>
  inspectDigitalSignatures(await PDFDocument.load(bytes), bytes);

describe('digital signature inspection and preservation', () => {
  it('cryptographically verifies the covered bytes and keeps the self-issued certificate untrusted', async () => {
    const original = Uint8Array.from(
      await readFile(`${fixtures}/approval.pdf`),
    );
    const result = await inspect(original);
    expect(result).toMatchObject({
      status: 'signed',
      signatures: [
        {
          integrity: 'verified',
          format: 'adbe.pkcs7.detached',
          laterBytes: 0,
          trust: 'not-checked',
          timestamp: 'not-checked',
          certificate: { commonName: 'PDFNeko Synthetic Certificate' },
        },
      ],
    });
    const bytes = Buffer.from(original).toString('latin1');
    expect(
      await inspect(fromLatin(bytes.replace('0 0 612 792', '0 0 611 792'))),
    ).toMatchObject({ signatures: [{ integrity: 'failed' }] });
    const tail = '% Synthetic trailing revision\n';
    expect(await inspect(fromLatin(bytes + tail))).toMatchObject({
      signatures: [{ integrity: 'verified', laterBytes: tail.length }],
    });
    const wrongRange = bytes.replace(/\/ByteRange \[ 0 /, '/ByteRange [ 1 ');
    expect(await inspect(fromLatin(wrongRange))).toMatchObject({
      signatures: [{ integrity: 'malformed' }],
    });
    const badCms = bytes.replace(/\/Contents <30/, '/Contents <FF');
    expect(await inspect(fromLatin(badCms))).toMatchObject({
      signatures: [{ integrity: 'malformed' }],
    });
    const unsupported = bytes.replace(
      'adbe.pkcs7.detached',
      'unknown.format.0000',
    );
    expect(await inspect(fromLatin(unsupported))).toMatchObject({
      signatures: [{ integrity: 'unsupported' }],
    });
    await expect(
      exportPages(original, [logical], () => {}),
    ).rejects.toMatchObject({ reason: 'signature-signed' });
  });

  it('keeps certified and empty signature-field documents readable and protects rewrite', async () => {
    const certified = Uint8Array.from(
      await readFile(`${fixtures}/certified.pdf`),
    );
    expect(await inspect(certified)).toMatchObject({
      status: 'certified',
      signatures: [
        { integrity: 'verified', certification: 2, fieldLocked: true },
      ],
    });
    await expect(
      exportPages(certified, [logical], () => {}),
    ).rejects.toMatchObject({ reason: 'signature-certified' });
    const empty = Uint8Array.from(await readFile(`${fixtures}/empty.pdf`));
    expect(await inspect(empty)).toEqual({
      status: 'empty',
      emptyFields: 1,
      signatures: [],
    });
    const reader = getDocument({ data: empty.slice(), verbosity: 0 });
    try {
      expect((await reader.promise).numPages).toBe(1);
    } finally {
      await reader.destroy();
    }
    await expect(exportPages(empty, [logical], () => {})).rejects.toMatchObject(
      { reason: 'signature-field' },
    );
  });

  it('verifies two incrementally signed revisions and reports the earlier coverage separately', async () => {
    const bytes = Uint8Array.from(await readFile(`${fixtures}/multiple.pdf`));
    const report = await inspect(bytes);
    expect(report.signatures).toHaveLength(2);
    expect(
      report.signatures.every(({ integrity }) => integrity === 'verified'),
    ).toBe(true);
    expect(report.signatures.map(({ laterBytes }) => laterBytes)).toEqual([
      expect.any(Number),
      0,
    ]);
    expect(report.signatures[0]?.laterBytes).toBeGreaterThan(1000);
    expect(report.signatures[1]?.certificate?.commonName).toBe(
      'PDFNeko Second Synthetic Certificate',
    );
  });
});

it('writes and recovers managed vector ink, cropped stamp and Unicode visual text without changing the original content', async () => {
  const pdf = await PDFDocument.create();
  const one = pdf.addPage([350, 500]);
  one.drawText('Original signed-looking text', { x: 30, y: 450 });
  const two = pdf.addPage([450, 320]);
  two.setRotation(degrees(90));
  two.setCropBox(8, 12, 424, 290);
  const input = await pdf.save();
  const editor = new PageEditor();
  editor.reset(2);
  editor.setGeometries(pdf.getPages().map(readPageGeometry));
  const base = {
    pageIds: ['1', '2'],
    opacity: 0.8,
    angle: 12,
    layer: 'foreground',
    position: {
      horizontal: 'center',
      vertical: 'middle',
      units: 'points',
      margin: 15,
      x: 0,
      y: 15,
    },
    width: 32,
  } as const;
  const png = Uint8Array.from(
    await readFile('tests/fixtures/source/images/alpha.png'),
  );
  const groups: Decoration[] = [
    {
      ...base,
      id: 'ink',
      kind: 'ink',
      signature: 'handwriting',
      ink: fitSignatureInk(
        [
          [
            [10, 10, 0.4],
            [30, 30, 0.8],
            [48, 10, 1],
          ],
        ],
        '#423589',
        4,
      ),
      signatureCaption: 'Ink note',
    },
    {
      ...base,
      id: 'stamp',
      kind: 'image',
      signature: 'stamp',
      asset: {
        id: 'alpha',
        blob: new Blob([png]),
        format: 'png',
        width: 120,
        height: 80,
        orientation: 1,
      },
      crop: { left: 0.1, right: 0, top: 0, bottom: 0.1 },
    },
    {
      ...base,
      id: 'typed',
      kind: 'text',
      signature: 'typed',
      style: { ...defaultTextStyle, size: 16 },
      text: '署名 한국어',
      signatureCaption: 'Synthetic signature',
    },
  ];
  editor.changeDecorations(groups);
  expect(editor.undo()).toBe(true);
  expect(editor.getSnapshot().decorations).toEqual([]);
  editor.redo();
  const plan = {
    groups: editor.getSnapshot().decorations,
    pages: [
      { id: '1', label: '1' },
      { id: '2', label: '2' },
    ],
  };
  const output = await exportPages(
    input,
    editor.getSnapshot().pages,
    () => {},
    undefined,
    provide,
    undefined,
    true,
    plan,
  );
  const reopened = await PDFDocument.load(output);
  expect(
    readDecorationGraph(reopened).groups.map(({ signature }) => signature),
  ).toEqual(['handwriting', 'stamp', 'typed']);
  expect(
    reopened.context
      .enumerateIndirectObjects()
      .filter(
        ([, v]) =>
          v instanceof PDFRawStream &&
          v.dict.get(key('Subtype')) === key('Image'),
      ),
  ).toHaveLength(2);
  const removal = await exportPages(
    output,
    editor.getSnapshot().pages,
    () => {},
    undefined,
    provide,
    undefined,
    true,
    { ...plan, groups: [] },
  );
  expect(readDecorationGraph(await PDFDocument.load(removal)).groups).toEqual(
    [],
  );
  const reader = getDocument({ data: output.slice(), verbosity: 0 });
  try {
    const page = await (await reader.promise).getPage(1);
    const extracted = (await page.getTextContent()).items
      .flatMap((v) => ('str' in v ? [v.str] : []))
      .join(' ');
    expect(extracted).toContain('Original signed-looking text');
    expect(extracted).toContain('署名');
    expect(extracted).toContain('한국어');
    expect(extracted).toContain('Ink note');
    expect((await page.getOperatorList()).fnArray).toContain(OPS.constructPath);
  } finally {
    await reader.destroy();
  }
});
