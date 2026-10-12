import { describe, expect, it } from 'vitest';
import {
  imageLayout,
  inspectImage,
  exportPixels,
  type ImageInfo,
  type ImagePdfOptions,
} from './images';
import { outputExtension, validateOutputNames } from './output-names';
const info: ImageInfo = {
  format: 'jpeg',
  width: 400,
  height: 200,
  orientation: 1,
};
const options: ImagePdfOptions = {
  paper: 'letter',
  width: 200,
  height: 300,
  margin: 36,
  landscape: false,
  fit: 'contain',
};
describe('image geometry and resource boundaries', () => {
  it('keeps aspect, centers and distinguishes contain from cover', () => {
    const contain = imageLayout(info, options),
      cover = imageLayout(info, { ...options, fit: 'cover' });
    expect(contain).toMatchObject({
      width: 612,
      height: 792,
      drawWidth: 540,
      drawHeight: 270,
      x: 36,
      y: 261,
    });
    expect(cover.drawHeight).toBe(720);
    expect(cover.x).toBeLessThan(0);
  });
  it('uses 96 pixels per inch for original size and respects EXIF transpose', () => {
    expect(
      imageLayout(
        { ...info, orientation: 6 },
        { ...options, paper: 'original', margin: 0 },
      ),
    ).toMatchObject({
      width: 150,
      height: 300,
      drawWidth: 150,
      drawHeight: 300,
    });
  });
  it('applies an explicit landscape choice even with original page dimensions', () => {
    expect(
      imageLayout(
        { ...info, orientation: 6 },
        { ...options, paper: 'original', margin: 0, landscape: true },
      ),
    ).toMatchObject({
      width: 300,
      height: 150,
      drawWidth: 75,
      drawHeight: 150,
      x: 112.5,
      y: 0,
    });
  });
  it('rejects invalid dimensions and margins rather than producing blank output', () => {
    for (const margin of [-1, 306, Infinity, NaN])
      expect(() => imageLayout(info, { ...options, margin })).toThrow(
        'invalid-operation',
      );
  });
  it('never silently lowers requested DPI', () => {
    expect(exportPixels(612, 792, 144, 4_000_000)).toEqual({
      width: 1224,
      height: 1584,
    });
    expect(() => exportPixels(612, 792, 600, 8_000_000)).toThrow(
      'memory-pressure',
    );
    expect(() => exportPixels(612, 792, NaN, 8_000_000)).toThrow(
      'invalid-operation',
    );
  });
  it('rejects unknown, truncated and deceptive inputs', () => {
    expect(() => inspectImage(new Uint8Array([71, 73, 70]))).toThrow(
      'unsupported-feature',
    );
    expect(() =>
      inspectImage(new Uint8Array([255, 216, 255, 224, 255, 255])),
    ).toThrow('invalid-output');
  });
  it('keeps old PDF-only validation and allows narrowly typed homogeneous raster batches', () => {
    expect(() => validateOutputNames(['page.png'])).toThrow();
    expect(outputExtension(['page-01.png', 'page-02.png'])).toBe('png');
    for (const names of [
      ['../page.png'],
      ['page.png', 'page.jpg'],
      ['CON.webp'],
      ['a.exe'],
      ['A.jpg', 'a.jpg'],
    ])
      expect(() => outputExtension(names)).toThrow();
  });
});
