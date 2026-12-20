import type { Page } from '@playwright/test';

export const layoutTruth = {
  columns: [
    'Field Report',
    'Alpha evidence',
    'First section',
    'Final detail',
    'Beta evidence',
    'Second section',
    'Closing detail',
  ],
  table: [
    ['Item', 'Count', 'Total'],
    ['Paper', '12', '$24.00'],
    ['SECRET', '', '$18.50'],
    ['Total', '12', '$42.50'],
  ],
  merged: [
    ['Order summary', '', 'Total'],
    ['Paper\nA4', '12', '$24.00'],
    ['Total', '12', '$24.00'],
  ],
  mixed: ['日本語の文章', '東京から通知', '資料を読む', 'Archive notice 2026'],
  borderless: [
    ['Item', 'Amount'],
    ['Paper', '$25.00'],
    ['Pens', '$12.00'],
    ['Total', '$37.00'],
  ],
} as const;
export type LayoutFixture = keyof typeof layoutTruth;

export async function layoutImage(page: Page, variant: LayoutFixture) {
  const result = await page.evaluate(
    async ({ variant, truth }) => {
      const canvas = document.createElement('canvas');
      canvas.width = 940;
      canvas.height = 700;
      const draw = canvas.getContext('2d')!;
      draw.fillStyle = 'white';
      draw.fillRect(0, 0, canvas.width, canvas.height);
      draw.fillStyle = '#161616';
      if (variant === 'columns') {
        draw.font = 'bold 45px Arial';
        draw.fillText(truth.columns[0], 55, 85);
        draw.font = '32px Arial';
        truth.columns
          .slice(1, 4)
          .forEach((text, i) => draw.fillText(text, 55, 250 + i * 44));
        truth.columns
          .slice(4)
          .forEach((text, i) => draw.fillText(text, 535, 250 + i * 44));
      } else if (variant === 'table' || variant === 'merged') {
        const xs = [55, 360, 600, 885],
          ys =
            variant === 'merged'
              ? [100, 220, 340, 460]
              : [100, 220, 340, 460, 580];
        draw.strokeStyle = '#111';
        draw.lineWidth = 4;
        for (const x of xs) {
          draw.beginPath();
          draw.moveTo(x, variant === 'merged' && x === xs[1] ? ys[1]! : ys[0]!);
          draw.lineTo(x, ys.at(-1)!);
          draw.stroke();
        }
        for (const y of ys) {
          draw.beginPath();
          draw.moveTo(xs[0]!, y);
          draw.lineTo(xs.at(-1)!, y);
          draw.stroke();
        }
        draw.font = '36px Arial';
        truth[variant].forEach((row, r) =>
          row.forEach((text, c) =>
            text
              .split('\n')
              .forEach((line, i, lines) =>
                draw.fillText(
                  line,
                  xs[c]! + 24,
                  ys[r]! + (lines.length > 1 ? 47 + 43 * i : 76),
                ),
              ),
          ),
        );
      } else if (variant === 'borderless') {
        draw.font = '34px Arial';
        truth.borderless.forEach((row, r) =>
          row.forEach((text, c) =>
            draw.fillText(text, c === 0 ? 70 : 600, 180 + 48 * r),
          ),
        );
      } else {
        const face = await new FontFace(
          'Layout fixture CJK',
          'url(/pdf-assets/editor-fonts/NotoSansCJKjp-Regular.ttf)',
        ).load();
        document.fonts.add(face);
        draw.font = '40px "Layout fixture CJK"';
        draw.textAlign = 'center';
        draw.textBaseline = 'middle';
        truth.mixed
          .slice(0, 3)
          .forEach((text, c) =>
            [...text].forEach((character, r) =>
              draw.fillText(character, 750 - c * 150, 110 + r * 49),
            ),
          );
        draw.font = '34px Arial';
        draw.textAlign = 'left';
        draw.textBaseline = 'alphabetic';
        draw.fillText(truth.mixed[3], 60, 650);
      }
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (value) =>
            value
              ? resolve(value)
              : reject(new Error('Fixture encoding failed')),
          'image/png',
        ),
      );
      return {
        bytes: [...new Uint8Array(await blob.arrayBuffer())],
        width: canvas.width,
        height: canvas.height,
      };
    },
    { variant, truth: layoutTruth },
  );
  return {
    png: Buffer.from(result.bytes),
    width: result.width,
    height: result.height,
  };
}
