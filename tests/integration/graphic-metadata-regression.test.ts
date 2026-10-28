import { it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { PDFDocument, PDFName } from 'pdf-lib';
import { stripJpegMetadata } from '../../packages/mutation/src/image-asset';
import { GraphicOutput } from '../../packages/mutation/src/graphic-output';
import { inspectImage, type ImageObject } from '@pdf/pdf-core';

it('removes private non-ICC APP2 while retaining ICC bytes and the JPEG scan', async () => {
  const original = new Uint8Array(
    await readFile('tests/fixtures/source/images/orientation-6.jpg'),
  );
  const segment = (data: Uint8Array) =>
    new Uint8Array([
      255,
      226,
      (data.length + 2) >> 8,
      (data.length + 2) & 255,
      ...data,
    ]);
  const secret = new TextEncoder().encode('private-location-sentinel');
  const icc = new TextEncoder().encode('ICC_PROFILE\0\x01\x01profile');
  const input = new Uint8Array([
    ...original.slice(0, 2),
    ...segment(secret),
    ...segment(icc),
    ...original.slice(2),
  ]);
  const output = stripJpegMetadata(input);
  expect(Buffer.from(output).includes(Buffer.from(secret))).toBe(false);
  expect(Buffer.from(output).includes(Buffer.from(icc))).toBe(true);
  const scan = Buffer.from(original).indexOf(Buffer.from([255, 218]));
  const outScan = Buffer.from(output).indexOf(Buffer.from([255, 218]));
  expect(Buffer.from(output.slice(outScan))).toEqual(
    Buffer.from(original.slice(scan)),
  );
});

it('validates only generated images when the source already has a similarly named form', async () => {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([300, 300]);
  const form = pdf.context.register(
    pdf.context.stream('q Q', {
      Type: 'XObject',
      Subtype: 'Form',
      BBox: [0, 0, 10, 10],
    }),
  );
  page.node.set(
    PDFName.of('Resources'),
    pdf.context.obj({ XObject: { PDFNekoImage0: form } }),
  );
  const bytes = new Uint8Array(
    await readFile('tests/fixtures/source/images/alpha.png'),
  );
  const info = inspectImage(bytes);
  const image: ImageObject = {
    id: 'i',
    kind: 'image',
    asset: {
      id: 'a',
      blob: new Blob([bytes]),
      format: 'png',
      width: info.width,
      height: info.height,
      orientation: 1,
    },
    matrix: [1, 0, 0, 1, 0, 0],
    width: 100,
    height: 100,
    opacity: 1,
    aspectLocked: true,
  };
  const output = new GraphicOutput(pdf);
  await output.append(page, image);
  const reopened = await PDFDocument.load(await pdf.save());
  expect(() => output.verify(reopened)).not.toThrow();
  expect(reopened.getPage(0).node.Resources()!.toString()).toContain(
    'PDFNekoImage0',
  );
});
