import type { Page } from '@playwright/test';
import { degrees, PDFDocument } from 'pdf-lib';

export const ocrTruth = [
  'Local recognition keeps this document private.',
  'Invoice 2048 - Total: $125.90',
  'Read the first line, then the second.',
  'Small print stays readable on screen.',
] as const;

export async function ocrImage(
  page: Page,
  sample: 'clean' | 'low-resolution' | 'skew' | 'noise' = 'clean',
  format: 'png' | 'jpeg' | 'webp' = 'png',
) {
  const pixels = await page.evaluate(
    async ({ sample, lines, format }) => {
      const canvas = document.createElement('canvas');
      const scale = sample === 'low-resolution' ? 0.42 : 1;
      canvas.width = Math.round(940 * scale);
      canvas.height = Math.round(450 * scale);
      const draw = canvas.getContext('2d')!;
      draw.fillStyle = 'white';
      draw.fillRect(0, 0, canvas.width, canvas.height);
      draw.scale(scale, scale);
      if (sample === 'skew') {
        draw.translate(25, -12);
        draw.rotate(0.055);
      }
      draw.fillStyle = '#151515';
      const fonts = [
        '36px Arial',
        '34px monospace',
        '31px Georgia',
        '21px Arial',
      ];
      lines.forEach((line, index) => {
        draw.font = fonts[index]!;
        draw.fillText(line, 55, 90 + index * 75);
      });
      if (sample === 'noise') {
        let seed = 19;
        draw.fillStyle = '#727272';
        for (let index = 0; index < 4200; index++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const x = seed % 940;
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          draw.fillRect(x, seed % 450, 1, 1);
        }
      }
      const blob = await new Promise<Blob>((resolve) =>
        canvas.toBlob((result) => resolve(result!), `image/${format}`, 0.87),
      );
      return [...new Uint8Array(await blob.arrayBuffer())];
    },
    { sample, lines: ocrTruth, format },
  );
  return Buffer.from(pixels);
}

export async function scannedOcrPdf(
  image: Uint8Array,
  pageCount: number,
  rotated = false,
  { width, height } = { width: 940, height: 450 },
) {
  const pdf = await PDFDocument.create();
  const png = await pdf.embedPng(image);
  for (let index = 0; index < pageCount; index++) {
    const page = pdf.addPage(
      rotated ? [height + 40, width + 40] : [width + 40, height + 40],
    );
    if (rotated) {
      page.setMediaBox(-9, 12, height + 40, width + 40);
      page.setCropBox(11, 32, height, width);
      page.setRotation(degrees(90));
      page.drawImage(png, {
        x: height + 11,
        y: 32,
        width,
        height,
        rotate: degrees(90),
      });
    } else {
      page.setCropBox(20, 20, width, height);
      page.drawImage(png, { x: 20, y: 20, width, height });
    }
  }
  return Buffer.from(await pdf.save());
}
