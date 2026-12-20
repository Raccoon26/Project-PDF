import { expect, it } from 'vitest';
import {
  analyzeOcrLayout,
  layoutAreasOverlap,
  safeOcrTsv,
  validTableGrid,
} from './ocr-layout';

function sample(width = 600, height = 600) {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const rect = (x: number, y: number, w: number, h: number) => {
    for (let row = y; row < y + h; row++)
      for (let col = x; col < x + w; col++)
        data.set([0, 0, 0, 255], (row * width + col) * 4);
  };
  return { width, height, data, rect };
}

it('keeps the reading order down one column before moving to the next', () => {
  const page = sample();
  for (let row = 0; row < 10; row++)
    for (const x of [30, 330]) page.rect(x, 65 + row * 30, 220, 12);
  const regions = analyzeOcrLayout(page, 'eng');
  expect(regions.length).toBe(2);
  expect(regions[0]!.area[2]).toBeLessThan(regions[1]!.area[0]);
  expect(regions[0]!.area[3] - regions[0]!.area[1]).toBeGreaterThan(0.4);
});

it('recognizes a bounded intersecting grid and keeps its caption separate', () => {
  const page = sample();
  for (const x of [50, 250, 420, 550]) page.rect(x, 150, 3, 305);
  for (const y of [150, 250, 350, 452]) page.rect(50, y, 503, 3);
  page.rect(60, 45, 270, 12);
  page.rect(70, 182, 45, 10);
  page.rect(280, 182, 55, 10);
  const regions = analyzeOcrLayout(page, 'eng');
  const table = regions.find((region) => region.kind === 'table');
  expect(table?.grid?.columns).toHaveLength(4);
  expect(table?.grid?.rows).toHaveLength(4);
  expect(regions[0]!.area[3]).toBeLessThan(table!.area[1]);
  expect(regions).toHaveLength(2);
  expect(validTableGrid(table!.grid!, table!.area)).toBe(true);
  expect(
    regions.some((region, index) =>
      regions
        .slice(index + 1)
        .some((other) => layoutAreasOverlap(region.area, other.area)),
    ),
  ).toBe(false);
});

it('infers a horizontal merged cell only when its interior divider is absent for the full row', () => {
  const page = sample();
  for (const x of [50, 420, 550]) page.rect(x, 150, 3, 305);
  page.rect(250, 250, 3, 205);
  for (const y of [150, 250, 350, 452]) page.rect(50, y, 503, 3);
  const table = analyzeOcrLayout(page, 'eng').find((region) => region.grid);
  expect(table?.grid?.spans).toEqual([{ row: 0, column: 0, columns: 2 }]);
  expect(table?.grid?.columns).toHaveLength(4);
});

it('distinguishes tall Japanese columns from a horizontal footer', () => {
  const page = sample();
  for (const x of [200, 260, 320, 380, 440])
    for (let row = 0; row < 13; row++) page.rect(x, 50 + row * 29, 21, 21);
  page.rect(120, 545, 320, 18);
  const regions = analyzeOcrLayout(page, 'jpn+eng');
  expect(regions.some((region) => region.language === 'jpn_vert')).toBe(true);
  expect(regions.at(-1)).toMatchObject({ language: 'jpn+eng', kind: 'footer' });
});

it('does not invent a table for isolated horizontal rules', () => {
  const page = sample();
  for (const y of [50, 100, 200]) page.rect(30, y, 400, 2);
  expect(
    analyzeOcrLayout(page, 'eng').some((region) => region.kind === 'table'),
  ).toBe(false);
});

it('rejects malformed sample and grids and escapes spreadsheet formulas', () => {
  expect(() =>
    analyzeOcrLayout(
      { width: 2, height: 2, data: new Uint8ClampedArray(3) },
      'eng',
    ),
  ).toThrow('limit');
  expect(
    validTableGrid(
      { columns: [0, 0.5, 0.3], rows: [0, 1], ruled: false },
      [0, 0, 1, 1],
    ),
  ).toBe(false);
  expect(
    safeOcrTsv([
      ['=2+2', ' +1', '@A', '-5', 'a\tb', ''],
      ['￥500', 'OK'],
    ]),
  ).toBe("'=2+2\t' +1\t'@A\t'-5\ta b\t\n￥500\tOK");
});
