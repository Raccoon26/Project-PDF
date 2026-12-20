import type { PageBox } from './geometry';
import {
  OcrError,
  ocrPolicy,
  type OcrLanguage,
  type OcrRasterSample,
} from './ocr';

export const ocrLayoutKinds = [
  'text',
  'title',
  'subtitle',
  'paragraph',
  'list',
  'table',
  'image',
  'caption',
  'header',
  'footer',
  'page-number',
  'footnote',
  'unknown',
] as const;
export type OcrLayoutKind = (typeof ocrLayoutKinds)[number];

/** Edges are normalized in the original displayed raster, never PDF indices. */
export interface OcrTableGrid {
  readonly columns: readonly number[];
  readonly rows: readonly number[];
  readonly ruled: boolean;
  /** Only horizontal spans with a fully absent interior divider are inferred. */
  readonly spans?: readonly {
    readonly row: number;
    readonly column: number;
    readonly columns: number;
  }[];
}
export interface OcrLayoutRegion {
  readonly id: string;
  readonly area: PageBox;
  readonly kind: OcrLayoutKind;
  readonly language: OcrLanguage;
  readonly review: boolean;
  readonly grid?: OcrTableGrid;
}

export const ocrLayoutPolicy = Object.freeze({
  maxRegions: 24,
  maxCells: 144,
  analysisSide: 1000,
  maxFiles: 10,
});

export function validLayoutArea(area: PageBox): boolean {
  return (
    area.every((edge) => Number.isFinite(edge) && edge >= 0 && edge <= 1) &&
    area[2] - area[0] >= 0.002 &&
    area[3] - area[1] >= 0.002
  );
}
export function layoutAreasOverlap(a: PageBox, b: PageBox): boolean {
  return (
    Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1e-6 &&
    Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1e-6
  );
}

export function validTableGrid(grid: OcrTableGrid, area: PageBox): boolean {
  if (
    grid.rows.length > ocrLayoutPolicy.maxCells + 1 ||
    grid.columns.length > ocrLayoutPolicy.maxCells + 1 ||
    (grid.spans?.length ?? 0) > ocrLayoutPolicy.maxCells
  )
    return false;
  const ordered = (edges: readonly number[], start: number, end: number) =>
    edges.length >= 2 &&
    edges.every(
      (edge, index) =>
        Number.isFinite(edge) &&
        edge >= start - 1e-6 &&
        edge <= end + 1e-6 &&
        (index === 0 || edge - edges[index - 1]! >= 0.002),
    );
  const occupied = new Set<string>();
  for (const span of grid.spans ?? []) {
    if (
      !Number.isSafeInteger(span.row) ||
      !Number.isSafeInteger(span.column) ||
      !Number.isSafeInteger(span.columns) ||
      span.row < 0 ||
      span.row >= grid.rows.length - 1 ||
      span.column < 0 ||
      span.columns < 2 ||
      span.column + span.columns >= grid.columns.length
    )
      return false;
    for (
      let column = span.column;
      column < span.column + span.columns;
      column++
    ) {
      const id = `${span.row}:${column}`;
      if (occupied.has(id)) return false;
      occupied.add(id);
    }
  }
  return (
    ordered(grid.columns, area[0], area[2]) &&
    ordered(grid.rows, area[1], area[3]) &&
    (grid.columns.length - 1) * (grid.rows.length - 1) <=
      ocrLayoutPolicy.maxCells
  );
}

export function tableColumnSpan(
  grid: OcrTableGrid,
  row: number,
  column: number,
): number {
  const span = grid.spans?.find(
    (item) =>
      item.row === row &&
      column >= item.column &&
      column < item.column + item.columns,
  );
  return span ? (column === span.column ? span.columns : 0) : 1;
}

type Segment = {
  readonly position: number;
  readonly lastPosition: number;
  readonly start: number;
  readonly end: number;
};
function ruleSegments(
  mask: Uint8Array,
  width: number,
  height: number,
  vertical: boolean,
): Segment[] {
  const length = vertical ? height : width;
  const count = vertical ? width : height;
  const segments: Segment[] = [];
  const minimum = Math.max(35, Math.floor(length * 0.13));
  for (let position = 0; position < count; position++) {
    let start = -1;
    for (let i = 0; i <= length; i++) {
      const dark =
        i < length &&
        mask[vertical ? i * width + position : position * width + i];
      if (dark && start < 0) start = i;
      if (!dark && start >= 0) {
        if (i - start >= minimum)
          segments.push({
            position,
            lastPosition: position,
            start,
            end: i - 1,
          });
        start = -1;
      }
    }
  }
  // Collapse rule thickness; keep only similar adjacent segments.
  const merged: Segment[] = [];
  let lastPosition = -1;
  for (const segment of segments) {
    const previous = merged.at(-1);
    if (
      previous &&
      segment.position - lastPosition <= 2 &&
      Math.abs(segment.start - previous.start) <= 3 &&
      Math.abs(segment.end - previous.end) <= 3
    ) {
      merged[merged.length - 1] = {
        ...previous,
        lastPosition: segment.position,
        start: Math.min(previous.start, segment.start),
        end: Math.max(previous.end, segment.end),
      };
    } else merged.push(segment);
    lastPosition = segment.position;
  }
  return merged;
}

/** Only assert a ruled grid when both directions have aligned, intersecting rules. */
function ruledGrid(
  mask: Uint8Array,
  width: number,
  height: number,
): { grid: OcrTableGrid; area: PageBox } | undefined {
  const horizontal = ruleSegments(mask, width, height, false);
  const vertical = ruleSegments(mask, width, height, true);
  // Very dense texture is not sufficient evidence of a table.
  if (horizontal.length > 160 || vertical.length > 160) return undefined;
  for (const first of horizontal) {
    const rows = horizontal.filter(
      (line) =>
        Math.abs(line.start - first.start) <= 5 &&
        Math.abs(line.end - first.end) <= 5,
    );
    if (rows.length < 3) continue;
    const top = rows[0]!.position,
      bottom = rows.at(-1)!.position;
    const candidates = vertical.filter(
      (line) =>
        line.position >= first.start - 4 &&
        line.position <= first.end + 4 &&
        line.start >= top - 5 &&
        line.end <= bottom + 5 &&
        rows.some(
          (row, index) =>
            index < rows.length - 1 &&
            line.start <= row.position + 4 &&
            line.end >= rows[index + 1]!.position - 4,
        ),
    );
    const cols = candidates.filter(
      (line, index) =>
        !index || line.position - candidates[index - 1]!.position > 4,
    );
    if (
      cols.length < 3 ||
      Math.abs(cols[0]!.position - first.start) > 5 ||
      Math.abs(cols.at(-1)!.position - first.end) > 5
    )
      continue;
    // Outer edges must be intact. Interior dividers can disappear for an
    // entire row, which establishes a horizontal merged cell.
    const spans: { row: number; column: number; columns: number }[] = [];
    let uncertain = false;
    for (let row = 0; row < rows.length - 1; row++) {
      const start = rows[row]!.position + 5,
        end = rows[row + 1]!.position - 5;
      if (end <= start) {
        uncertain = true;
        break;
      }
      let spanStart = 0;
      for (let column = 0; column < cols.length; column++) {
        const x = cols[column]!.position;
        let dark = 0;
        for (let y = start; y < end; y++) {
          for (let dx = -2; dx <= 2; dx++)
            if (x + dx >= 0 && x + dx < width && mask[y * width + x + dx]) {
              dark++;
              break;
            }
        }
        const coverage = dark / (end - start);
        if (coverage >= 0.8) {
          if (column - spanStart > 1)
            spans.push({ row, column: spanStart, columns: column - spanStart });
          spanStart = column;
        } else if (
          coverage > 0.13 ||
          column === 0 ||
          column === cols.length - 1
        ) {
          uncertain = true;
          break;
        }
      }
      if (uncertain) break;
    }
    if (uncertain) continue;
    const grid = {
      columns: cols.map((line) => line.position / width),
      rows: rows.map((line) => line.position / height),
      ruled: true,
      ...(spans.length ? { spans } : {}),
    };
    const area: PageBox = [
      Math.max(0, Math.min(first.start, cols[0]!.position) - 1) / width,
      Math.max(0, Math.min(top, cols[0]!.start) - 1) / height,
      Math.min(width, Math.max(first.end, cols.at(-1)!.lastPosition) + 2) /
        width,
      Math.min(
        height,
        Math.max(rows.at(-1)!.lastPosition, cols.at(-1)!.end) + 2,
      ) / height,
    ];
    if (validTableGrid(grid, area)) return { grid, area };
  }
  return undefined;
}

interface Cut {
  readonly start: number;
  readonly end: number;
}
function gaps(
  counts: readonly number[],
  start: number,
  end: number,
  minimum: number,
): Cut[] {
  const result: Cut[] = [];
  let first = -1;
  for (let i = start; i <= end; i++) {
    if (i < end && counts[i] === 0) {
      if (first < 0) first = i;
    } else if (first >= 0) {
      if (first > start && i < end && i - first >= minimum)
        result.push({ start: first, end: i });
      first = -1;
    }
  }
  return result;
}

function bands(
  counts: readonly number[],
  start: number,
  end: number,
): number[] {
  const result: number[] = [];
  let length = 0;
  for (let i = start; i <= end; i++) {
    if (i < end && counts[i]) length++;
    else if (length) {
      result.push(length);
      length = 0;
    }
  }
  return result.sort((a, b) => a - b);
}

/** Bounded whitespace segmentation, performed in a Worker on a sampled raster. */
export function analyzeOcrLayout(
  sample: OcrRasterSample,
  language: OcrLanguage,
): readonly OcrLayoutRegion[] {
  const { width, height, data } = sample;
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    Math.max(width, height) > ocrLayoutPolicy.analysisSide ||
    data.length !== width * height * 4
  )
    throw new OcrError('limit');
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < mask.length; i++) {
    const offset = i * 4;
    mask[i] =
      data[offset + 3]! > 128 &&
      (data[offset]! * 77 + data[offset + 1]! * 150 + data[offset + 2]! * 29) /
        256 <
        150
        ? 1
        : 0;
  }
  const detectedGrid = ruledGrid(mask, width, height);
  const grid = detectedGrid?.grid;
  const regions: Omit<OcrLayoutRegion, 'id'>[] = [];
  const horizontalLanguage = language === 'jpn_vert' ? 'jpn+eng' : language;
  if (grid) {
    const area = detectedGrid!.area;
    regions.push({
      area,
      kind: 'table',
      language: horizontalLanguage,
      grid,
      review: true,
    });
    for (
      let y = Math.max(0, Math.floor(area[1] * height) - 2);
      y < Math.min(height, Math.ceil(area[3] * height) + 3);
      y++
    ) {
      mask.fill(
        0,
        y * width + Math.max(0, Math.floor(area[0] * width) - 2),
        y * width + Math.min(width, Math.ceil(area[2] * width) + 3),
      );
    }
  }
  function segment(box: PageBox, depth: number) {
    const [x0, y0, x1, y1] = box;
    const xs = Array<number>(width).fill(0),
      ys = Array<number>(height).fill(0);
    let ink = 0;
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++)
        if (mask[y * width + x]) {
          xs[x]!++;
          ys[y]!++;
          ink++;
        }
    if (!ink) return;
    let left = x0,
      right = x1,
      top = y0,
      bottom = y1;
    while (!xs[left]) left++;
    while (!xs[right - 1]) right--;
    while (!ys[top]) top++;
    while (!ys[bottom - 1]) bottom--;
    const w = right - left,
      h = bottom - top;
    const xBands = bands(xs, left, right),
      yBands = bands(ys, top, bottom);
    const medianX = xBands[Math.floor(xBands.length / 2)] ?? w;
    const medianY = yBands[Math.floor(yBands.length / 2)] ?? h;
    const xGaps = gaps(xs, left, right, Math.max(7, width * 0.035));
    const yGaps = gaps(
      ys,
      top,
      bottom,
      Math.max(8, height * 0.027, medianY * 1.75),
    );
    const widest = (list: Cut[]) =>
      list.sort((a, b) => b.end - b.start - (a.end - a.start))[0];
    const xGap = widest(xGaps),
      yGap = widest(yGaps);
    // Header/footer separation takes precedence over a column gutter. Vertical
    // blocks keep their columns together for the existing vertical model.
    const vertical =
      language.includes('jpn') &&
      h >= height * 0.24 &&
      h > w * 0.72 &&
      (w < h * 0.22 ||
        (xBands.length >= 2 &&
          medianX < h * 0.22 &&
          !!xGap &&
          xGap.end - xGap.start > medianX * 0.4));
    if (depth < 7 && regions.length < ocrLayoutPolicy.maxRegions - 1) {
      const cutY =
        yGap &&
        (!xGap ||
          (yGap.end - yGap.start) / height >= (xGap.end - xGap.start) / width ||
          vertical);
      if (cutY) {
        segment([x0, y0, x1, yGap.start], depth + 1);
        segment([x0, yGap.end, x1, y1], depth + 1);
        return;
      }
      if (xGap && !vertical) {
        segment([x0, y0, xGap.start, y1], depth + 1);
        segment([xGap.end, y0, x1, y1], depth + 1);
        return;
      }
    }
    const area: PageBox = [
      Math.max(x0, left - 2) / width,
      Math.max(y0, top - 2) / height,
      Math.min(x1, right + 2) / width,
      Math.min(y1, bottom + 2) / height,
    ];
    if (!validLayoutArea(area)) return;
    const dense =
      ink / (w * h) > 0.55 && w >= width * 0.12 && h >= height * 0.1;
    let colorful = 0;
    if (w >= width * 0.12 && h >= height * 0.1) {
      for (let y = top; y < bottom; y += 2)
        for (let x = left; x < right; x += 2) {
          const i = (y * width + x) * 4;
          if (
            Math.max(data[i]!, data[i + 1]!, data[i + 2]!) -
              Math.min(data[i]!, data[i + 1]!, data[i + 2]!) >
            45
          )
            colorful++;
        }
    }
    const kind =
      colorful * 4 > w * h * 0.22
        ? 'image'
        : dense
          ? 'unknown'
          : h < height * 0.07 && top > height * 0.87
            ? 'footer'
            : h < height * 0.06 && bottom < height * 0.13
              ? 'header'
              : 'text';
    regions.push({
      area,
      kind,
      language: vertical ? 'jpn_vert' : horizontalLanguage,
      review: true,
    });
  }
  // Split around the table so every non-table region is disjoint from it.
  if (grid) {
    const [l, t, r, b] = regions[0]!.area;
    const x0 = Math.floor(l * width),
      y0 = Math.floor(t * height),
      x1 = Math.ceil(r * width),
      y1 = Math.ceil(b * height);
    segment([0, 0, width, y0], 0);
    segment([0, y0, x0, y1], 0);
    segment([x1, y0, width, y1], 0);
    segment([0, y1, width, height], 0);
    regions.sort((a, b) => a.area[1] - b.area[1] || a.area[0] - b.area[0]);
  } else segment([0, 0, width, height], 0);
  if (
    regions.length > ocrLayoutPolicy.maxRegions ||
    regions.some((region, index) =>
      regions
        .slice(index + 1)
        .some((other) => layoutAreasOverlap(region.area, other.area)),
    )
  )
    return [
      {
        id: 'region-1',
        area: [0, 0, 1, 1],
        kind: 'unknown',
        language,
        review: true,
      },
    ];
  return regions.length
    ? regions.map((region, index) => ({ ...region, id: `region-${index + 1}` }))
    : [
        {
          id: 'region-1',
          area: [0, 0, 1, 1],
          kind: 'unknown',
          language,
          review: true,
        },
      ];
}

export function classifyOcrText(
  region: OcrLayoutRegion,
  text: string,
  confidence: number,
): OcrLayoutRegion {
  if (
    region.kind !== 'text' &&
    region.kind !== 'header' &&
    region.kind !== 'footer'
  )
    return region;
  const lines = text.trim().split(/\r?\n/u).filter(Boolean);
  let kind: OcrLayoutKind = region.kind;
  if (!text.trim()) kind = 'unknown';
  else if (region.kind === 'footer' && /^\s*\d+\s*$/u.test(text))
    kind = 'page-number';
  else if (
    region.kind === 'text' &&
    lines.length > 1 &&
    lines.every((line) => /^\s*(?:[•●▪-]|\d+[.)])\s/u.test(line))
  )
    kind = 'list';
  else if (region.kind === 'text' && lines.length > 1) kind = 'paragraph';
  else if (/^(?:Figure|Fig\.|図|그림)\s*\d+/iu.test(text.trim()))
    kind = 'caption';
  return {
    ...region,
    kind,
    review: region.review || confidence < ocrPolicy.lowConfidence,
  };
}

/** Prevent spreadsheet formula evaluation in exported/copyable table cells. */
export function safeOcrTsv(rows: readonly (readonly string[])[]): string {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const clean = cell.replace(/[\t\r\n]/gu, ' ');
          return /^[\s\uFEFF]*[=+\-@]/u.test(clean.normalize('NFKC'))
            ? `'${clean}`
            : clean;
        })
        .join('\t'),
    )
    .join('\n');
}
