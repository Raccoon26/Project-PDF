/// <reference types="node" />
import { readFile } from 'node:fs/promises';
import { PDFDocument, PDFRawStream, PDFName, PDFDict } from 'pdf-lib';
import { expect, it } from 'vitest';
import { inspectImage } from '@pdf/pdf-core';
import { appendImage } from './image-pdf';
it('embeds original JPEG stream byte-for-byte, all EXIF transforms and correct physical dimensions', async () => {
  const pdf = await PDFDocument.create();
  const originals: Uint8Array[] = [];
  for (let n = 1; n <= 8; n++) {
    const bytes = new Uint8Array(
      await readFile(`tests/fixtures/source/images/orientation-${n}.jpg`),
    );
    originals.push(bytes);
    const info = inspectImage(bytes);
    expect(info.orientation).toBe(n);
    await appendImage(pdf, bytes, info, {
      paper: 'original',
      width: 1,
      height: 1,
      margin: 0,
      landscape: false,
      fit: 'contain',
    });
  }
  const saved = await PDFDocument.load(await pdf.save());
  for (let i = 0; i < 8; i++) {
    const page = saved.getPage(i);
    expect(page.getSize()).toEqual(
      i < 4 ? { width: 90, height: 60 } : { width: 60, height: 90 },
    );
    const resources = page.node.Resources()!,
      objects = resources.lookup(PDFName.of('XObject'), PDFDict);
    const stream = objects.lookup(objects.keys()[0]!);
    if (!(stream instanceof PDFRawStream))
      throw new Error('Missing image stream');
    expect(stream.dict.get(PDFName.of('Filter'))?.toString()).toBe(
      '/DCTDecode',
    );
    expect(stream.contents).toEqual(originals[i]);
  }
});
it('preserves PNG alpha as an image soft mask rather than flattening onto white', async () => {
  const bytes = new Uint8Array(
    await readFile('tests/fixtures/source/images/alpha.png'),
  );
  const pdf = await PDFDocument.create();
  await appendImage(pdf, bytes, inspectImage(bytes), {
    paper: 'letter',
    width: 1,
    height: 1,
    margin: 20,
    landscape: false,
    fit: 'contain',
  });
  const saved = await PDFDocument.load(await pdf.save()),
    objects = saved
      .getPage(0)
      .node.Resources()!
      .lookup(PDFName.of('XObject'), PDFDict);
  const stream = objects.lookup(objects.keys()[0]!);
  expect(stream).toBeInstanceOf(PDFRawStream);
  if (!(stream instanceof PDFRawStream))
    throw new Error('Missing image stream');
  expect(stream.dict.has(PDFName.of('SMask'))).toBe(true);
});
it('keeps RGB ICC data attached to the unmodified JPEG image stream', async () => {
  const bytes = new Uint8Array(
    await readFile('tests/fixtures/source/images/srgb-profile.jpg'),
  );
  const pdf = await PDFDocument.create();
  await appendImage(pdf, bytes, inspectImage(bytes), {
    paper: 'original',
    width: 1,
    height: 1,
    landscape: false,
    margin: 0,
    fit: 'contain',
  });
  const output = await PDFDocument.load(await pdf.save());
  const streams = output.context
    .enumerateIndirectObjects()
    .map(([, obj]) => obj)
    .filter((obj) => obj instanceof PDFRawStream);
  const image = streams.find(
    (obj) => obj.dict.get(PDFName.of('Subtype'))?.toString() === '/Image',
  )!;
  expect(image.contents).toEqual(bytes);
  expect(image.dict.get(PDFName.of('ColorSpace'))?.toString()).toContain(
    '/ICCBased',
  );
  expect(
    streams.some((obj) => obj.dict.get(PDFName.of('N'))?.toString() === '3'),
  ).toBe(true);
});
it('rejects unsupported PNG profiles and CMYK instead of silently changing colors', async () => {
  for (const name of ['profile.png', 'cmyk.jpg']) {
    const input = new Uint8Array(
      await readFile('tests/fixtures/source/images/' + name),
    );
    expect(() => inspectImage(input)).toThrow('unsupported-feature');
  }
});
