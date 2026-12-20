import {
  classifyOcrText,
  ocrLayoutPolicy,
  ocrPolicy,
  OcrError,
  safeOcrTsv,
  transformBox,
  invertMatrix,
  validLayoutArea,
  validTableGrid,
  tableColumnSpan,
  layoutAreasOverlap,
  type LogicalPage,
  type OcrLanguage,
  type OcrLayoutRegion,
  type OcrPreparation,
  type OcrRecognition,
  type OcrRecognitionEngine,
  type PageBox,
  type OcrProgress,
  type OcrRegion,
  type OcrErrorCode,
} from '@pdf/pdf-core';
import {
  placeOcrResult,
  type OcrRaster,
  type OcrPageResult,
} from './ocr-raster';

export interface LayoutCell {
  readonly row: number;
  readonly column: number;
  readonly area: PageBox;
  readonly recognition?: OcrRecognition;
  readonly reviewed?: OcrRecognition;
  readonly error?: OcrErrorCode;
}
export interface LayoutBlock extends OcrLayoutRegion {
  readonly excluded?: boolean;
  readonly pageId?: string;
  readonly pdfBox?: PageBox;
  readonly recognition?: OcrRecognition;
  readonly reviewed?: OcrRecognition;
  readonly cells?: readonly LayoutCell[];
  readonly error?: OcrErrorCode;
}

const compact = (text: string) => text.replace(/\s/gu, '');
export const blockRawRecognition = (
  block: LayoutBlock,
): readonly OcrRecognition[] =>
  block.cells
    ? block.cells.flatMap((cell) =>
        cell.recognition ? [cell.recognition] : [],
      )
    : block.recognition
      ? [block.recognition]
      : [];
export const blockRecognition = (
  block: LayoutBlock,
): readonly OcrRecognition[] =>
  block.excluded
    ? []
    : block.cells
      ? block.cells.flatMap((cell) =>
          cell.recognition ? [cell.reviewed ?? cell.recognition] : [],
        )
      : block.recognition
        ? [block.reviewed ?? block.recognition]
        : [];
export const blockText = (block: LayoutBlock) =>
  blockRecognition(block)
    .map((result) => result.text)
    .join('\n');
export function layoutRecognitionSize(blocks: readonly LayoutBlock[]) {
  const results = blocks.flatMap(blockRawRecognition);
  return results.reduce(
    (size, result) => ({
      regions:
        size.regions +
        result.words.length +
        result.lines.length +
        result.sentences.reduce(
          (sum, sentence) => sum + sentence.boxes.length,
          0,
        ),
      characters: size.characters + result.rawText.length,
    }),
    { regions: 0, characters: 0 },
  );
}

/** Infer title and footnote roles only with substantial relative type-size evidence. */
export function classifyLayoutBlocks(
  blocks: readonly LayoutBlock[],
  raster: OcrRaster,
): readonly LayoutBlock[] {
  const height = (line: OcrRegion) => {
    const box = raster.pdfToPixels
      ? transformBox(raster.pdfToPixels, line.box)
      : line.box;
    return box[3] - box[1];
  };
  const sizes = blocks
    .filter((block) => !block.grid && block.language !== 'jpn_vert')
    .flatMap((block) => block.recognition?.lines.map(height) ?? [])
    .sort((a, b) => a - b);
  if (sizes.length < 4) return blocks;
  const median = sizes[Math.floor(sizes.length / 2)]!;
  let title = false;
  return blocks.map((block, index) => {
    if (
      block.language === 'jpn_vert' ||
      !block.recognition ||
      block.grid ||
      !['text', 'header', 'footer'].includes(block.kind)
    )
      return block;
    const lines = block.recognition.lines;
    if (
      lines.length === 1 &&
      index === 0 &&
      block.area[1] < 0.2 &&
      height(lines[0]!) > median * 1.45
    ) {
      title = true;
      return { ...block, kind: 'title', review: true };
    }
    if (
      title &&
      index === 1 &&
      lines.length === 1 &&
      block.area[1] < 0.33 &&
      height(lines[0]!) > median * 1.15
    )
      return { ...block, kind: 'subtitle', review: true };
    if (
      block.area[1] > 0.7 &&
      lines.length &&
      lines.every((line) => height(line) < median * 0.75) &&
      /^\s*(?:\d+[.)]|[*†‡])/u.test(block.recognition.text)
    )
      return { ...block, kind: 'footnote', review: true };
    return block;
  });
}
export function completeLayout(blocks: readonly LayoutBlock[]): boolean {
  if (
    !blocks.length ||
    blocks.length > ocrLayoutPolicy.maxRegions ||
    new Set(blocks.map((block) => block.id)).size !== blocks.length ||
    !blocks.some((block) => !block.excluded)
  )
    return false;
  return blocks.every((block, index) => {
    if (!validLayoutArea(block.area)) return false;
    if (block.excluded) return true;
    if (
      block.error ||
      blocks
        .slice(index + 1)
        .some(
          (other) =>
            !other.excluded && layoutAreasOverlap(block.area, other.area),
        )
    )
      return false;
    if (block.grid) {
      if (!validTableGrid(block.grid, block.area) || !block.cells) return false;
      const expected = tableAreas(block);
      if (
        block.cells.length !== expected.length ||
        !expected.every((cell, i) => {
          const actual = block.cells![i];
          return (
            actual &&
            actual.row === cell.row &&
            actual.column === cell.column &&
            actual.recognition &&
            !actual.error
          );
        })
      )
        return false;
    } else if (!block.recognition) return false;
    return [...blockRawRecognition(block), ...blockRecognition(block)].every(
      (result) =>
        compact(result.rawText) ===
        compact(result.lines.map((line) => line.text).join('')),
    );
  });
}
/** Explicit correction preserves the original recognition and the selected
 * line's original quadrilateral. Word positions are invalid for edited text. */
export function correctLayoutLine(
  recognition: OcrRecognition,
  index: number,
  value: string,
): OcrRecognition {
  if (
    !recognition.lines[index] ||
    !value.trim() ||
    value.length > 2000 ||
    Array.from(value).some(
      (character) =>
        character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
    )
  )
    throw new OcrError('limit');
  const original = recognition.lines[index]!;
  const lines = recognition.lines.map((line, i) =>
    i === index ? { ...line, text: value } : line,
  );
  const text = lines.map((line) => line.text).join('\n');
  return {
    ...recognition,
    text,
    rawText: text,
    lines,
    words: recognition.words.filter(
      (word) => word.lineIndex !== original.lineIndex,
    ),
    sentences: [],
  };
}

export function layoutTable(
  block: LayoutBlock,
): readonly (readonly string[])[] {
  const grid = block.grid;
  if (!grid || !block.cells) return [];
  const cells = new Map(
    block.cells.map((cell) => [
      `${cell.row}:${cell.column}`,
      (cell.reviewed ?? cell.recognition)?.text ?? '',
    ]),
  );
  return Array.from({ length: grid.rows.length - 1 }, (_, row) =>
    Array.from(
      { length: grid.columns.length - 1 },
      (_, column) => cells.get(`${row}:${column}`) ?? '',
    ),
  );
}
export const copyLayoutTable = (block: LayoutBlock) =>
  safeOcrTsv(layoutTable(block));

function tableAreas(region: OcrLayoutRegion): LayoutCell[] {
  if (!region.grid || !validTableGrid(region.grid, region.area))
    throw new OcrError('limit');
  const { columns, rows } = region.grid;
  return rows.slice(0, -1).flatMap((top, row) =>
    columns.slice(0, -1).flatMap((left, column): LayoutCell[] => {
      const span = tableColumnSpan(region.grid!, row, column);
      return span
        ? [
            {
              row,
              column,
              area: [left, top, columns[column + span]!, rows[row + 1]!],
            },
          ]
        : [];
    }),
  );
}

export function cellRecognitionArea(area: PageBox): PageBox {
  const [left, top, right, bottom] = area;
  const dx = Math.min(0.006, (right - left) / 10),
    dy = Math.min(0.006, (bottom - top) / 10);
  return [left + dx, top + dy, right - dx, bottom - dy];
}

/** Each block keeps its own raw engine result and original-space projection. */
export async function recognizeLayoutBlock(
  engine: OcrRecognitionEngine,
  raster: OcrRaster,
  page: LogicalPage | undefined,
  region: OcrLayoutRegion,
  preparation: OcrPreparation,
  signal: AbortSignal,
  progress: OcrProgress,
): Promise<LayoutBlock> {
  if (!validLayoutArea(region.area)) throw new OcrError('limit');
  async function recognize(area: PageBox, report = progress) {
    const prepared = await engine.preprocess(
      raster,
      {
        ...preparation,
        writing: region.language === 'jpn_vert' ? 'vertical' : 'horizontal',
        region: area,
      },
      signal,
    );
    const result = await engine.recognize(
      prepared.pixels,
      region.language,
      signal,
      report,
      'region',
    );
    if (signal.aborted) throw new OcrError('cancelled');
    return placeOcrResult(result, raster, page, region.language, prepared);
  }
  try {
    if (region.grid) {
      const cells = tableAreas(region);
      // Larger grids stay reviewable, but only bounded automatic cell OCR is attempted.
      if (cells.length > 36) return { ...region, error: 'limit' };
      const results: LayoutCell[] = [];
      for (const [cellIndex, cell] of cells.entries()) {
        try {
          const recognition = await recognize(
            cellRecognitionArea(cell.area),
            (phase, fraction) =>
              progress(phase, (cellIndex + fraction) / cells.length),
          );
          results.push({ ...cell, recognition });
          const size = layoutRecognitionSize([{ ...region, cells: results }]);
          if (
            size.regions > ocrPolicy.maxRegionsPerPage ||
            size.characters > ocrPolicy.maxTextPerPage
          )
            return { ...region, error: 'limit' };
        } catch (error) {
          if (signal.aborted) throw new OcrError('cancelled');
          results.push({
            ...cell,
            error: error instanceof OcrError ? error.code : 'engine',
          });
        }
      }
      return { ...region, cells: results };
    }
    const recognition = await recognize(region.area);
    return {
      ...classifyOcrText(region, recognition.text, recognition.confidence),
      recognition,
    };
  } catch (error) {
    if (signal.aborted) throw new OcrError('cancelled');
    return {
      ...region,
      error: error instanceof OcrError ? error.code : 'engine',
    };
  }
}

/** Single source of truth for reviewed copy and export order. */
export function assembleLayout(
  raster: Pick<OcrRaster, 'width' | 'height' | 'rotation' | 'pdfToPixels'>,
  page: LogicalPage | undefined,
  language: OcrLanguage,
  blocks: readonly LayoutBlock[],
): OcrPageResult {
  const words: OcrRegion[] = [],
    lines: OcrRegion[] = [];
  const recognized = blocks.flatMap((block) =>
    blockRecognition(block).map((recognition) => ({ block, recognition })),
  );
  let index = 0,
    chars = 0;
  for (const [layoutGroup, { block, recognition }] of recognized.entries()) {
    chars += recognition.rawText.length;
    const ids = new Map<number, number>();
    for (const line of recognition.lines) {
      const id = ++index;
      if (line.lineIndex !== undefined) ids.set(line.lineIndex, id);
      lines.push({
        ...line,
        lineIndex: id,
        language: block.language,
        layoutGroup,
      });
    }
    for (const word of recognition.words) {
      const id =
        word.lineIndex === undefined ? undefined : ids.get(word.lineIndex);
      words.push({
        ...word,
        ...(id === undefined ? {} : { lineIndex: id }),
        language: block.language,
      });
    }
  }
  const rawText = blocks
    .flatMap(blockRawRecognition)
    .map((recognition) => recognition.rawText)
    .join('\n');
  if (
    words.length + lines.length > ocrPolicy.maxRegionsPerPage ||
    Math.max(chars, rawText.length) > ocrPolicy.maxTextPerPage
  )
    throw new OcrError('limit');
  return {
    page,
    pageId: page?.id ?? 'image',
    language,
    rotation: raster.rotation,
    width: raster.width,
    height: raster.height,
    ...(raster.pdfToPixels ? { pdfToPixels: raster.pdfToPixels } : {}),
    text: blocks.map(blockText).filter(Boolean).join('\n'),
    rawText,
    confidence: recognized.length
      ? recognized.reduce(
          (sum, { recognition }) => sum + recognition.confidence,
          0,
        ) / recognized.length
      : 0,
    lines,
    words,
    sentences: recognized.flatMap(({ recognition }) => recognition.sentences),
    layout: blocks.map((block) => ({
      ...block,
      pageId: page?.id ?? 'image',
      ...(raster.pdfToPixels
        ? {
            pdfBox: transformBox(invertMatrix(raster.pdfToPixels), [
              block.area[0] * raster.width,
              block.area[1] * raster.height,
              block.area[2] * raster.width,
              block.area[3] * raster.height,
            ]),
          }
        : {}),
    })),
  };
}

/** Detect simple borderless numeric tables only from aligned complete columns.
 * Keep the recognition segments verbatim, including empty/unknown cells. */
export function inferBorderlessTable(
  blocks: readonly LayoutBlock[],
  raster: OcrRaster,
): readonly LayoutBlock[] {
  if (
    blocks.length < 2 ||
    blocks.length > 6 ||
    blocks.some(
      (block) =>
        block.grid || !block.recognition || block.language === 'jpn_vert',
    )
  )
    return blocks;
  const ordered = [...blocks].sort((a, b) => a.area[0] - b.area[0]);
  const columns = ordered.map((block) => block.recognition!.lines);
  const count = columns[0]!.length;
  if (
    count < 3 ||
    count > 20 ||
    columns.some((lines) => lines.length !== count)
  )
    return blocks;
  const display = (line: OcrRegion) =>
    raster.pdfToPixels ? transformBox(raster.pdfToPixels, line.box) : line.box;
  const center = (line: OcrRegion) =>
    (display(line)[1] + display(line)[3]) / (2 * raster.height);
  if (
    columns.some((lines) =>
      lines.some(
        (line, index) =>
          Math.abs(center(line) - center(columns[0]![index]!)) > 0.018,
      ),
    ) ||
    !columns.some(
      (lines) =>
        lines
          .slice(1)
          .filter((line) => /^[\s\p{Sc}\p{N}.,%()+-]+$/u.test(line.text))
          .length >=
        count - 1,
    )
  )
    return blocks;
  const xEdges = [
    ordered[0]!.area[0],
    ...ordered
      .slice(1)
      .map((block, index) => (ordered[index]!.area[2] + block.area[0]) / 2),
    ordered.at(-1)!.area[2],
  ];
  const yEdges = [
    Math.min(...ordered.map((block) => block.area[1])),
    ...columns[0]!
      .slice(1)
      .map((line, index) => (center(columns[0]![index]!) + center(line)) / 2),
    Math.max(...ordered.map((block) => block.area[3])),
  ];
  const area: PageBox = [
    xEdges[0]!,
    yEdges[0]!,
    xEdges.at(-1)!,
    yEdges.at(-1)!,
  ];
  const grid = { columns: xEdges, rows: yEdges, ruled: false };
  if (!validTableGrid(grid, area)) return blocks;
  if (
    ordered.some(
      (block) =>
        compact(block.recognition!.rawText) !==
        compact(block.recognition!.lines.map((line) => line.text).join('')),
    ) ||
    ordered.some((block) => block.language !== ordered[0]!.language)
  )
    return blocks;
  const candidate = {
    id: 'borderless-table',
    area,
    grid,
    kind: 'table' as const,
    language: ordered[0]!.language,
    review: true,
  };
  const cells = tableAreas(candidate).map((cell) => {
    const original = ordered[cell.column]!.recognition!;
    const line = original.lines[cell.row]!;
    const recognition: OcrRecognition = {
      text: line.text,
      rawText: line.text,
      confidence: line.confidence,
      lines: [line],
      words: original.words.filter((word) => word.lineIndex === line.lineIndex),
      sentences: [],
    };
    return { ...cell, recognition };
  });
  return [{ ...candidate, cells }];
}
