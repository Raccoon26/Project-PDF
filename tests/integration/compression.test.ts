import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import {
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  PDFString,
  concatTransformationMatrix,
  drawObject,
  decodePDFRawStream,
} from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  compressionPresets,
  defaultCompressionOptions,
  validateCompressionOptions,
} from '@pdf/pdf-core';
import {
  compressOpened,
  openCompression,
} from '../../packages/mutation/src/compression-backend';
import { boundedInflate } from '../../packages/mutation/src/compression-streams';
import { imageExtent } from '../../packages/mutation/src/compression-placement';
import { imageSize } from '../../packages/mutation/src/compression-images';
import { WorkerCompressionEngine } from '../../packages/mutation/src/compression-engine';
import { compressionFixture } from '../fixtures/compression-fixture';

const key = PDFName.of;
describe('PDF compression', () => {
  it('uses physical axis lengths and keeps the original aspect ratio and resolution floor', () => {
    expect(imageExtent([0, 150, -80, 0, 20, 40], 2)).toEqual([300, 160]);
    expect(imageSize(1200, 600, [144, 72], 180)).toEqual([360, 180]);
    expect(imageSize(120, 60, [144, 72], 180)).toEqual([120, 60]);
    expect(
      validateCompressionOptions({
        ...defaultCompressionOptions,
        preset: 'maximum',
      }),
    ).toMatchObject(compressionPresets.maximum);
    expect(() =>
      validateCompressionOptions({
        ...defaultCompressionOptions,
        preset: 'maximum',
        targetBytes: 1400,
        minimumQuality: 75,
      }),
    ).toThrow('invalid-operation');
  });

  it('compresses PDF streams and shares matching images while preserving text, links, field values and every pixel', async () => {
    const bytes = await compressionFixture(420, 330);
    const opened = await openCompression(bytes);
    expect(opened.analysis).toMatchObject({
      images: 2,
      editableImages: 2,
      potentialDuplicates: 1,
      pages: 2,
      annotations: true,
      forms: true,
    });
    const first = await compressOpened(opened, defaultCompressionOptions);
    expect(first.outputBytes).toBeLessThan(first.inputBytes / 2);
    expect(first.duplicates).toBe(1);
    expect(first.streams).toBeGreaterThan(0);
    expect(first.images).toBe(0);
    const output = await PDFDocument.load(first.bytes!, {
      updateMetadata: false,
    });
    expect(output.getTitle()).toBe('Compression verification');
    expect(output.getForm().getTextField('patient.reference').getText()).toBe(
      'Sample 45',
    );
    const imageRefs = output
      .getPages()
      .map(
        (page) =>
          page.node.Resources()!.lookup(key('XObject'), PDFDict).values()[0]!,
      );
    expect(imageRefs[0]).toBe(imageRefs[1]);
    const image = output.context.lookup(imageRefs[0]);
    expect(image).toBeInstanceOf(PDFRawStream);
    const originalStream = opened.images.values().next().value!;
    expect(
      Buffer.compare(
        Buffer.from(decodePDFRawStream(image as PDFRawStream).decode()),
        Buffer.from(originalStream.contents),
      ),
    ).toBe(0);
    const check = getDocument({ data: first.bytes!.slice(), verbosity: 0 });
    try {
      const page = await (await check.promise).getPage(1);
      expect((await page.getTextContent()).items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ str: 'Persistent OCR 3051' }),
        ]),
      );
      expect(await page.getAnnotations()).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ subtype: 'Link' }),
          expect.objectContaining({
            fieldName: 'patient.reference',
            fieldValue: 'Sample 45',
            hasAppearance: true,
          }),
        ]),
      );
    } finally {
      await check.destroy();
    }
    const second = await compressOpened(opened, defaultCompressionOptions);
    expect(second.outputBytes).toBe(first.outputBytes);
    const alreadyOptimized = await compressOpened(
      await openCompression(first.bytes!),
      defaultCompressionOptions,
    );
    expect(alreadyOptimized.outputBytes).toBe(first.outputBytes);
    expect(alreadyOptimized.bytes).toBeUndefined();
  });

  it('keeps the source when the selected policy produces no saving and reports a missed target', async () => {
    const bytes = await compressionFixture(100, 80, 1);
    const opened = await openCompression(bytes);
    const unsupported = await compressOpened(opened, {
      ...defaultCompressionOptions,
      preset: 'custom',
      lossless: false,
      jpeg: false,
      dpi: 600,
      targetBytes: 1024,
    });
    expect(unsupported.outputBytes).toBeLessThanOrEqual(bytes.length);
    expect(unsupported.targetMet).toBe(false);
  });

  it('still compresses same-resolution gray raster streams in Balanced mode', async () => {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([144, 144]);
    const samples = new Uint8Array(360 * 360).fill(225);
    const ref = pdf.context.register(
      pdf.context.stream(samples, {
        Type: 'XObject',
        Subtype: 'Image',
        Width: 360,
        Height: 360,
        ColorSpace: 'DeviceGray',
        BitsPerComponent: 8,
      }),
    );
    page.pushOperators(
      concatTransformationMatrix(144, 0, 0, 144, 0, 0),
      drawObject(page.node.newXObject('Scan', ref)),
    );
    const compressed = await compressOpened(
      await openCompression(await pdf.save({ useObjectStreams: false })),
      { ...defaultCompressionOptions, preset: 'balanced' },
    );
    expect(compressed.images).toBe(0);
    expect(compressed.outputBytes).toBeLessThan(compressed.inputBytes / 10);
    const reopened = await PDFDocument.load(compressed.bytes!);
    const image = reopened.context.lookup(ref) as PDFRawStream;
    expect(decodePDFRawStream(image).decode()).toEqual(samples);
  });

  it('retains CMYK and masked image bytes, tagged metadata, layers, and embedded attachments', async () => {
    const original = await PDFDocument.load(
      await compressionFixture(480, 330),
      {
        updateMetadata: false,
      },
    );
    const page = original.getPage(0);
    const cmyk = await original.embedJpg(
      await readFile('tests/fixtures/source/images/cmyk.jpg'),
    );
    const alpha = await original.embedPng(
      await readFile('tests/fixtures/source/images/alpha.png'),
    );
    page.drawImage(cmyk, { x: 15, y: 10, width: 15, height: 15 });
    page.drawImage(alpha, { x: 50, y: 10, width: 15, height: 15 });
    const layer = original.context.register(
      original.context.obj({
        Type: 'OCG',
        Name: PDFString.of('Synthetic layer'),
      }),
    );
    original.catalog.set(
      key('OCProperties'),
      original.context.obj({
        OCGs: [layer],
        D: { BaseState: 'ON', OFF: [layer] },
      }),
    );
    original.catalog.set(
      key('MarkInfo'),
      original.context.obj({ Marked: true }),
    );
    original.catalog.set(
      key('StructTreeRoot'),
      original.context.register(
        original.context.obj({ Type: 'StructTreeRoot', K: [] }),
      ),
    );
    await original.attach(new Uint8Array([8, 6, 7, 5]), 'sample.dat');
    const opened = await openCompression(
      await original.save({ useObjectStreams: false }),
    );
    const before = [cmyk.ref, alpha.ref].map(
      (ref) => opened.pdf.context.lookup(ref) as PDFRawStream,
    );
    const compressed = await compressOpened(opened, defaultCompressionOptions);
    const after = await PDFDocument.load(compressed.bytes!, {
      updateMetadata: false,
    });
    for (const [index, ref] of [cmyk.ref, alpha.ref].entries()) {
      const stored = after.context.lookup(ref) as PDFRawStream;
      expect(stored.dict.toString()).toBe(before[index]!.dict.toString());
      expect(stored.contents).toEqual(before[index]!.contents);
    }
    for (const property of [
      'OCProperties',
      'MarkInfo',
      'StructTreeRoot',
      'Names',
    ])
      expect(after.catalog.lookup(key(property))?.toString()).toEqual(
        opened.pdf.catalog.lookup(key(property))?.toString(),
      );
    const attachment = after.context
      .enumerateIndirectObjects()
      .find(
        ([, item]) =>
          item instanceof PDFRawStream &&
          item.dict.lookup(key('Type')) === key('EmbeddedFile'),
      )?.[1] as PDFRawStream;
    expect(decodePDFRawStream(attachment).decode()).toEqual(
      new Uint8Array([8, 6, 7, 5]),
    );
  });

  it('rejects protected inputs and bounds expanded data before attempting an optimization', async () => {
    for (const file of [
      'signatures/certified.pdf',
      'signatures/approval.pdf',
      'signatures/multiple.pdf',
      'password.pdf',
    ]) {
      const pending = openCompression(
        await readFile(`tests/fixtures/source/${file}`),
      );
      if (file === 'password.pdf')
        await expect(pending).rejects.toThrow('encrypted');
      else
        await expect(pending).rejects.toMatchObject({
          reason: expect.stringMatching(/^signature-/u),
        });
    }
    const pdf = await PDFDocument.create();
    expect(() =>
      boundedInflate(
        pdf.context.flateStream(new Uint8Array(4096)).contents,
        1024,
      ),
    ).toThrow('memory-pressure');
  });

  it('rejects sources beyond the common or device limit before reading any bytes', async () => {
    const engine = new WorkerCompressionEngine();
    for (const [sourceMiB, budgetMiB] of [
      [33, 96],
      [65, 384],
      [100, 384],
      [500, 384],
    ]) {
      const source = {
        name: 'too-large.pdf',
        sizeBytes: sourceMiB! * 1024 * 1024,
        async readRange() {
          throw new Error('Over-budget source was read');
        },
        async close() {},
      };
      await expect(
        engine.open(source, {
          signal: new AbortController().signal,
          budget: {
            maxMemoryBytes: budgetMiB! * 1024 * 1024,
            maxConcurrency: 1,
            maxQueuedJobs: 1,
          },
        }),
      ).rejects.toThrow('memory-pressure');
    }
  });
});
