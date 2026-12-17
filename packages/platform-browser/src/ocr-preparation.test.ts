import { describe, expect, it } from 'vitest';
import {
  defaultOcrAdjustments,
  invertMatrix,
  ocrPolicy,
  transformPoint,
} from '@pdf/pdf-core';
import {
  adjustPixels,
  autoAdjustments,
  correctionAngle,
  inkBounds,
  type InkPlane,
} from './ocr-pixels';
import {
  ocrSourceBox,
  planOcrRaster,
  prepareOcrRaster,
} from './ocr-preparation';

describe('OCR preprocessing math', () => {
  it('round-trips coordinates after crop, quarter turn, skew and scale within the original raster cap', () => {
    const crop = ocrSourceBox(4096, 1200, [0.15, 0.2, 0.8, 0.85]);
    const plan = planOcrRaster(crop, 86.5, 1.8, 9);
    const back = invertMatrix(plan.sourceToPrepared);
    for (const point of [
      [615, 240],
      [2500, 830],
      [1000, 440],
    ] as const) {
      const mapped = transformPoint(plan.sourceToPrepared, point);
      expect(mapped[0]).toBeGreaterThanOrEqual(0);
      expect(mapped[0]).toBeLessThan(plan.width);
      expect(mapped[1]).toBeGreaterThanOrEqual(0);
      expect(mapped[1]).toBeLessThan(plan.height);
      const recovered = transformPoint(back, mapped);
      expect(recovered[0]).toBeCloseTo(point[0], 7);
      expect(recovered[1]).toBeCloseTo(point[1], 7);
    }
    expect(Math.max(plan.width, plan.height)).toBeLessThanOrEqual(
      ocrPolicy.maxSide,
    );
    expect(plan.width * plan.height).toBeLessThanOrEqual(ocrPolicy.maxPixels);
    expect(() => ocrSourceBox(100, 100, [0, 0, 0.01, 0.02])).toThrow(
      'preprocess',
    );
    expect(() => ocrSourceBox(100, 100, [0, Number.NaN, 1, 1])).toThrow(
      'preprocess',
    );
  });

  it('leaves level lines unchanged and finds fine skew in either writing direction', () => {
    function textLines(degrees: number, vertical: boolean): InkPlane {
      const width = 180,
        height = 180;
      const values = new Uint8Array(width * height).fill(255);
      const slope = Math.tan((degrees * Math.PI) / 180);
      for (const baseline of [29, 61, 93, 125]) {
        for (let inline = 20; inline < 150; inline++) {
          if (inline % 13 > 8) continue;
          const block = baseline + Math.round((inline - 20) * slope);
          for (let stroke = 0; stroke < 3; stroke++) {
            const x = vertical ? block + stroke : inline;
            const y = vertical ? inline : block + stroke;
            values[y * width + x] = 25;
          }
        }
      }
      return { values, width, height };
    }
    expect(correctionAngle(textLines(0, false), false, false)).toBe(0);
    expect(correctionAngle(textLines(4, false), false, false)).toBeCloseTo(
      -4,
      0,
    );
    expect(correctionAngle(textLines(4, true), true, false)).toBeCloseTo(4, 0);
  });

  it('detects light text on dark paper, avoids an empty page, and locates manual trim bounds', () => {
    const width = 100,
      height = 100;
    const values = new Uint8Array(width * height).fill(232);
    for (let y = 21; y < 49; y++)
      values.fill(40, width * y + 25, width * y + 60);
    expect(inkBounds({ values, width, height }, false)).toEqual([
      25, 21, 60, 49,
    ]);
    const inverted = values.map((value) => 255 - value);
    expect(
      autoAdjustments({ values: inverted, width, height }, 1000, 1000).invert,
    ).toBe(true);
    expect(
      correctionAngle(
        { values: new Uint8Array(10000).fill(255), width, height },
        false,
        false,
      ),
    ).toBe(0);
  });

  it('keeps photo color for tone correction and distinguishes grayscale from adaptive thresholding', () => {
    const raster = (rgb: readonly number[]) => {
      const data = new Uint8ClampedArray(48 * 48 * 4).fill(255);
      data.set(rgb, 0);
      return { width: 48, height: 48, data } as ImageData;
    };
    const color = raster([90, 50, 20]);
    const gray = raster([90, 50, 20]);
    const binary = raster([90, 50, 20]);
    adjustPixels(color, {
      ...defaultOcrAdjustments,
      brightness: 20,
      contrast: 25,
    });
    expect([...color.data.slice(0, 4)]).toEqual([123, 83, 53, 255]);
    adjustPixels(gray, { ...defaultOcrAdjustments, grayscale: true });
    expect([...gray.data.slice(0, 4)]).toEqual([56, 56, 56, 255]);
    adjustPixels(binary, { ...defaultOcrAdjustments, binary: true });
    expect([...binary.data.slice(0, 4)]).toEqual([0, 0, 0, 255]);
    expect([...binary.data.slice(4, 8)]).toEqual([255, 255, 255, 255]);
  });

  it('returns an unchanged PDF raster from the sample without decoding the original pixels', async () => {
    const sample = {
      width: 64,
      height: 48,
      data: new Uint8ClampedArray(64 * 48 * 4).fill(255),
    };
    await expect(
      prepareOcrRaster({
        raster: {
          // There is no usable bitmap here. The clean sample needs no pixel work.
          pixels: new Blob(),
          width: 640,
          height: 480,
          sample,
        },
        preparation: { mode: 'auto', writing: 'horizontal' },
      }),
    ).resolves.toBeNull();
  });
});
