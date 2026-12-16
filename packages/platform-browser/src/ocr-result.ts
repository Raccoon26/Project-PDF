import {
  OcrError,
  ocrPolicy,
  type OcrRecognition,
  type OcrRegion,
  type OcrSentence,
} from '@pdf/pdf-core';

export const confidence = (score: number) =>
  Number.isFinite(score) ? Math.min(100, Math.max(0, score)) : 0;

function sentencesFromWords(
  words: readonly OcrRegion[],
  wordLines: readonly number[],
): OcrSentence[] {
  const engineText = words.map((word) => word.text).join(' ');
  const sentences: OcrSentence[] = [];
  const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
  let position = 0;
  let index = 0;
  for (const { segment, index: from } of segmenter.segment(engineText)) {
    const boxes: OcrRegion['box'][] = [];
    const start = index;
    let sum = 0;
    while (index < words.length && position < from + segment.length) {
      const word = words[index]!;
      const previous = boxes.at(-1);
      if (previous && wordLines[index] === wordLines[index - 1]) {
        const [x0, y0, x1, y1] = word.box;
        boxes[boxes.length - 1] = [
          Math.min(previous[0], x0),
          Math.min(previous[1], y0),
          Math.max(previous[2], x1),
          Math.max(previous[3], y1),
        ];
      } else boxes.push(word.box);
      sum += word.confidence;
      position += word.text.length + 1;
      index++;
    }
    if (boxes.length)
      sentences.push({
        text: segment.trim(),
        confidence: sum / (index - start),
        boxes,
      });
  }
  return sentences;
}

/** TSV keeps per-word geometry without serializing symbol alternatives or page images. */
export function readTesseractResult(output: {
  readonly tsv: string;
  readonly text: string;
  readonly confidence: number;
}): OcrRecognition {
  if (
    typeof output.text !== 'string' ||
    typeof output.tsv !== 'string' ||
    output.text.length > ocrPolicy.maxTextPerPage ||
    output.tsv.length > 800_000
  )
    throw new OcrError('limit');
  const words: OcrRegion[] = [];
  const lines: OcrRegion[] = [];
  const wordLines: number[] = [];
  let lineIndex = 0;
  let line: { box: OcrRegion['box']; words: OcrRegion[] } | undefined;
  function finishLine() {
    if (!line?.words.length) return;
    lines.push({
      box: line.box,
      text: line.words.map((word) => word.text).join(' '),
      confidence:
        line.words.reduce((sum, word) => sum + word.confidence, 0) /
        line.words.length,
    });
  }
  for (const row of output.tsv.split('\n')) {
    const columns = row.split('\t');
    const level = columns[0];
    if (level !== '4' && level !== '5') continue;
    if (level === '4') {
      finishLine();
      line = undefined;
      lineIndex++;
    }
    const [left, top, width, height] = columns.slice(6, 10).map(Number);
    if (
      left === undefined ||
      top === undefined ||
      width === undefined ||
      height === undefined ||
      ![left, top, width, height].every(Number.isSafeInteger) ||
      width <= 0 ||
      height <= 0
    )
      continue;
    const box = [left, top, left + width, top + height] as const;
    if (level === '4') {
      line = { box, words: [] };
      continue;
    }
    const text = columns.slice(11).join('\t').trim();
    if (!text) continue;
    const word = { box, text, confidence: confidence(Number(columns[10])) };
    words.push(word);
    wordLines.push(lineIndex);
    line?.words.push(word);
    if (words.length > ocrPolicy.maxRegionsPerPage) throw new OcrError('limit');
  }
  finishLine();
  return {
    text: output.text.trim(),
    confidence: confidence(output.confidence),
    lines,
    words,
    sentences: sentencesFromWords(words, wordLines),
  };
}
