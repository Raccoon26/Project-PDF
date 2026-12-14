import {
  RedactionError,
  redactionPolicy,
  type PageBox,
  type RedactionMark,
  type RedactionMatch,
  type RedactionSearch,
} from '@pdf/pdf-core';
import type { RedactionGlyph } from './redaction-runtime';

const patterns = {
  email:
    /[a-z0-9][a-z0-9._%+-]{0,63}@[a-z0-9][a-z0-9.-]{0,120}\.[a-z]{2,24}/giu,
  phone:
    /(?:\+\d{1,3}[-. ]?)?(?:\(\d{2,4}\)[-. ]?|\d{2,4}[-. ])\d{2,4}[-. ]\d{3,4}(?!\d)/gu,
  postal: /(?:〒\s*)?(?<!\d)\d{3}[-‐－]\d{4}(?!\d)/gu,
  date: /(?<!\d)(?:19|20)\d\d[-/.年]\s?(?:0?[1-9]|1[0-2])[-/.月]\s?(?:0?[1-9]|[12]\d|3[01])日?(?!\d)/gu,
} as const;

function queryPattern(query: RedactionSearch) {
  if (query.pattern !== 'literal') return new RegExp(patterns[query.pattern]);
  const literal = query.query.normalize('NFKC').trim();
  if (!literal || literal.length > redactionPolicy.maxQuery)
    throw new RedactionError('invalid-plan');
  // User input is a literal. Only whitespace between words becomes a pattern.
  const escaped = literal
    .split(/\s+/u)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'))
    .join('\\s+');
  return new RegExp(escaped, query.caseSensitive ? 'gu' : 'giu');
}

function union(a: PageBox, b: PageBox): PageBox {
  return [
    Math.min(a[0], b[0]),
    Math.min(a[1], b[1]),
    Math.max(a[2], b[2]),
    Math.max(a[3], b[3]),
  ];
}

function neighboring(a: PageBox, b: PageBox) {
  const sharedHeight = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  const gap = Math.max(a[0], b[0]) - Math.min(a[2], b[2]);
  return sharedHeight >= Math.min(a[3] - a[1], b[3] - b[1]) / 2 && gap <= 4;
}

export function searchRedactionPage(
  glyphs: readonly RedactionGlyph[],
  page: number,
  query: RedactionSearch,
  limit: number,
) {
  let text = '';
  const indexes: number[] = [];
  for (const [index, glyph] of glyphs.entries()) {
    const part = glyph.text.normalize('NFKC');
    if (text.length + part.length > redactionPolicy.maxPageCharacters * 4)
      throw new RedactionError('resource-limit');
    text += part;
    for (let offset = 0; offset < part.length; offset++) indexes.push(index);
  }
  const matches: RedactionMatch[] = [];
  for (const found of text.matchAll(queryPattern(query))) {
    if (matches.length >= limit) return { matches, limited: true };
    const start = indexes[found.index]!;
    const end = indexes[found.index + found[0].length - 1]!;
    const marks: RedactionMark[] = [];
    let line: PageBox | undefined;
    for (let index = start; index <= end; index++) {
      const glyph = glyphs[index]!;
      const box = glyph.box;
      if (!box) {
        if (glyph.text.trim()) throw new RedactionError('unsupported');
        if (line && /[\r\n]/u.test(glyph.text)) {
          marks.push({ page, box: line });
          line = undefined;
        }
        continue;
      }
      if (line && neighboring(line, box)) line = union(line, box);
      else {
        if (line) marks.push({ page, box: line });
        line = box;
      }
    }
    if (line) marks.push({ page, box: line });
    if (marks.length) matches.push({ marks, text: found[0] });
  }
  return { matches, limited: false };
}
