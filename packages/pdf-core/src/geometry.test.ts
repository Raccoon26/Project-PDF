import { describe, expect, it } from 'vitest';
import {
  blankGeometry,
  cropMargins,
  fromPoints,
  identityMatrix,
  invertMatrix,
  multiplyMatrices,
  pageSizes,
  pdfToVisible,
  resizePage,
  toPoints,
  transformBox,
  transformPoint,
  validateGeometry,
  visibleSize,
  type PdfPageGeometry,
} from './geometry';
import { centeredImage, validateGraphic } from './graphic-editor';
import { textVisibleMatrix } from './text-editor';
const origin = (rotation = 0): PdfPageGeometry => ({
  ...blankGeometry(200, 100),
  mediaBox: [10, 20, 210, 120],
  cropBox: [10, 20, 210, 120],
  rotation,
  userUnit: 2,
});
describe('physical page geometry', () => {
  it.each([0, 90, 180, 270])(
    'centers an EXIF-rotated image on a cropped nonzero page at %i degrees',
    (rotation) => {
      const edit = cropMargins(
        { geometry: origin(rotation), transform: identityMatrix },
        { top: 6, bottom: 10, left: 9, right: 5 },
      );
      const image = centeredImage(edit, 'example', {
        id: 'sample',
        blob: new Blob(['sample'], { type: 'image/jpeg' }),
        format: 'jpeg',
        width: 1600,
        height: 900,
        orientation: 6,
      });
      const [width, height] = visibleSize(edit.geometry);
      const visible = textVisibleMatrix(image, edit);
      const [x, y] = transformPoint(visible, [
        image.width / 2,
        image.height / 2,
      ]);
      expect(x).toBeCloseTo(width / 2);
      expect(y).toBeCloseTo(height / 2);
      expect(image.width / image.height).toBeCloseTo(900 / 1600);
      expect(image.width).toBeLessThanOrEqual(width * 0.6);
      expect(image.height).toBeLessThanOrEqual(height * 0.6);
      expect(() => validateGraphic(image)).not.toThrow();
    },
  );
  it('uses canonical physical points and exact ISO sizes without repeated label rounding', () => {
    expect(toPoints(25.4, 'mm')).toBe(72);
    expect(fromPoints(72, 'in')).toBe(1);
    expect(fromPoints(pageSizes.A4[0], 'mm')).toBeCloseTo(210, 12);
    expect(fromPoints(pageSizes.A4[1], 'mm')).toBeCloseTo(297, 12);
    let n = pageSizes.A4[0];
    for (let i = 0; i < 1000; i++) n = toPoints(fromPoints(n, 'mm'), 'mm');
    expect(n).toBeCloseTo(pageSizes.A4[0], 10);
    expect(pageSizes.Letter).toEqual([612, 792]);
    expect(pageSizes.Legal).toEqual([612, 1008]);
  });
  it.each([0, 90, 180, 270])(
    'maps all corners and invertible physical units with %i rotation',
    (rotation) => {
      const g = origin(rotation),
        m = pdfToVisible(g),
        size = visibleSize(g);
      expect(transformBox(m, g.cropBox)).toEqual([0, 0, ...size]);
      const p = transformPoint(invertMatrix(m), transformPoint(m, [55, 77]));
      expect(p[0]).toBeCloseTo(55);
      expect(p[1]).toBeCloseTo(77);
      expect(multiplyMatrices(invertMatrix(m), m)).toEqual(identityMatrix);
    },
  );
  it.each([
    [0, [15, 35, 190, 110]],
    [90, [20, 25, 195, 100]],
    [180, [30, 30, 205, 105]],
    [270, [25, 40, 200, 115]],
  ] as const)(
    'applies screen-side margins at rotation %i',
    (rotation, expected) => {
      const g = origin(rotation),
        result = cropMargins(
          { geometry: g, transform: identityMatrix },
          { top: 20, bottom: 30, left: 10, right: 40 },
        );
      expect(result.geometry.cropBox).toEqual(expected);
      expect(result.geometry.mediaBox).toBe(g.mediaBox);
      expect(result.transform).toBe(identityMatrix);
    },
  );
  it('same physical margins apply independently to mixed page sizes', () => {
    const margin = { top: 10, bottom: 20, left: 30, right: 40 };
    for (const [w, h] of [
      [100, 200],
      [300, 500],
    ]) {
      const g = blankGeometry(w!, h!);
      const result = cropMargins(
        { geometry: g, transform: identityMatrix },
        margin,
      );
      expect(visibleSize(result.geometry)).toEqual([w! - 70, h! - 30]);
    }
  });
  it.each([0, 90, 180, 270])(
    'fits rotated/nonzero/UserUnit content without distortion (%i)',
    (rotation) => {
      const g = origin(rotation),
        before = { geometry: g, transform: identityMatrix };
      const result = resizePage(before, 600, 600, 'fit');
      expect(visibleSize(result.geometry)).toEqual([600, 600]);
      const box = transformBox(result.transform, g.cropBox);
      expect(box).toEqual(
        rotation % 180 ? [150, 0, 450, 600] : [0, 150, 600, 450],
      );
      expect(result.geometry.userUnit).toBe(1);
      expect(result.geometry.rotation).toBe(0);
      expect(result.clip).toEqual(g.cropBox);
    },
  );
  it('canvas-only preserves physical scale and centers rather than stretching', () => {
    const g = origin(90),
      result = resizePage(
        { geometry: g, transform: identityMatrix },
        600,
        600,
        'canvas',
      );
    expect(transformBox(result.transform, g.cropBox)).toEqual([
      200, 100, 400, 500,
    ]);
  });
  it('sequential fit/crop retains original content coordinate transform and clipping', () => {
    const original = blankGeometry(200, 100);
    const cropped = cropMargins(
      { geometry: original, transform: identityMatrix },
      { top: 10, bottom: 10, left: 20, right: 20 },
    );
    const first = resizePage(cropped, 400, 400, 'fit');
    const second = resizePage(first, 800, 800, 'fit');
    expect(transformBox(second.transform, cropped.geometry.cropBox)).toEqual([
      0, 200, 800, 600,
    ]);
    expect(second.clip).toEqual(cropped.geometry.cropBox);
  });
  it.each([0, -1, NaN, Infinity])(
    'rejects invalid sizes and units: %s',
    (value) => {
      expect(() => blankGeometry(value, 100)).toThrow();
      expect(() =>
        validateGeometry({ ...origin(), userUnit: value }),
      ).toThrow();
    },
  );
  it('rejects inverted/disjoint/absurd boxes, rotation, singular transforms and excessive margins', () => {
    expect(() =>
      validateGeometry({ ...origin(), cropBox: [20, 0, 10, 100] }),
    ).toThrow();
    expect(() =>
      validateGeometry({ ...origin(), cropBox: [300, 400, 500, 600] }),
    ).toThrow();
    expect(() => validateGeometry({ ...origin(), rotation: 45 })).toThrow();
    expect(() => blankGeometry(14401, 10)).toThrow();
    expect(() => invertMatrix([0, 0, 0, 0, 0, 0])).toThrow();
    expect(() =>
      cropMargins(
        { geometry: origin(), transform: identityMatrix },
        { top: 200, bottom: 0, left: 0, right: 0 },
      ),
    ).toThrow();
  });
});

it('preserves explicit prepress boxes under resize while missing boxes follow CropBox defaults', () => {
  const geometry = {
    ...blankGeometry(200, 100),
    trimBox: [20, 10, 180, 90] as const,
    explicitBoxes: ['trimBox'] as const,
  };
  const edit = { geometry, transform: identityMatrix };
  const cropped = cropMargins(edit, {
    top: 10,
    bottom: 10,
    left: 20,
    right: 20,
  });
  expect(cropped.geometry.artBox).toEqual(cropped.geometry.cropBox);
  expect(cropped.geometry.trimBox).toEqual(geometry.trimBox);
  const resized = resizePage(edit, 400, 400, 'fit');
  expect(resized.geometry.trimBox).toEqual([40, 120, 360, 280]);
  expect(resized.geometry.artBox).toEqual(resized.geometry.cropBox);
});
