import {
  OcrError,
  ocrPolicy,
  type OcrRecognition,
  type OcrLanguage,
  type OcrRegion,
  type OcrSentence,
} from '@pdf/pdf-core';

export const confidence = (score: number) =>
  Number.isFinite(score) ? Math.min(100, Math.max(0, score)) : 0;

const japaneseStart =
  /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}、。！？「」・ー]/u;
const japaneseEnd =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}、。！？「」・ー]$/u;

function regionText(words: readonly OcrRegion[], japanese: boolean) {
  let text = '';
  const ends: number[] = [];
  for (const [index, word] of words.entries()) {
    const previous = words[index - 1];
    if (
      previous &&
      !(
        japanese &&
        japaneseEnd.test(previous.text) &&
        japaneseStart.test(word.text)
      )
    )
      text += ' ';
    text += word.text;
    ends.push(text.length);
  }
  return { text, ends };
}

function sentencesFromWords(
  words: readonly OcrRegion[],
  wordLines: readonly number[],
  locale: 'ja' | 'ko' | 'en',
): OcrSentence[] {
  const { text, ends } = regionText(words, locale === 'ja');
  const sentences: OcrSentence[] = [];
  const segmenter = new Intl.Segmenter(locale, { granularity: 'sentence' });
  let index = 0;
  for (const { segment, index: from } of segmenter.segment(text)) {
    const boxes: OcrRegion['box'][] = [];
    const start = index;
    let sum = 0;
    while (index < words.length) {
      const word = words[index]!;
      if (ends[index]! - word.text.length >= from + segment.length) break;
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
export function readTesseractResult(
  output: {
    readonly tsv: string;
    readonly text: string;
    readonly confidence: number;
  },
  language: OcrLanguage = 'eng',
): OcrRecognition {
  if (
    typeof output.text !== 'string' ||
    typeof output.tsv !== 'string' ||
    output.text.length > ocrPolicy.maxTextPerPage ||
    output.tsv.length > 800_000
  )
    throw new OcrError('limit');
  const words: OcrRegion[] = [];
  const lines: OcrRegion[] = [];
  const locale = language.includes('jpn')
    ? 'ja'
    : language.includes('kor')
      ? 'ko'
      : 'en';
  const wordLines: number[] = [];
  let lineIndex = 0;
  let line: { box: OcrRegion['box']; words: OcrRegion[] } | undefined;
  function finishLine() {
    if (!line?.words.length) return;
    lines.push({
      box: line.box,
      lineIndex: line.words[0]!.lineIndex!,
      text: regionText(line.words, locale === 'ja').text,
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
    const word = {
      box,
      text,
      lineIndex,
      confidence: confidence(Number(columns[10])),
    };
    words.push(word);
    wordLines.push(lineIndex);
    line?.words.push(word);
    if (words.length > ocrPolicy.maxRegionsPerPage) throw new OcrError('limit');
  }
  finishLine();
  return {
    text: output.text.trim(),
    rawText: output.text,
    confidence: confidence(output.confidence),
    lines,
    words,
    sentences: sentencesFromWords(words, wordLines, locale),
  };
}
