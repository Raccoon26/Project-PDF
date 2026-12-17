// Width folding is for the score only. Keep original recognized text in the report.
function normalize(text) {
  return text
    .normalize('NFKC')
    .trim()
    .replace(/\s+/gu, ' ')
    .replace(
      /(?<=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}、。]) +(?=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}、。])/gu,
      '',
    );
}

function edits(expected, actual) {
  const grid = [Array.from({ length: actual.length + 1 }, (_, index) => index)];
  for (const [row, value] of expected.entries()) {
    const next = [row + 1];
    for (const [column, received] of actual.entries()) {
      next.push(
        Math.min(
          grid[row][column] + Number(value !== received),
          grid[row][column + 1] + 1,
          next[column] + 1,
        ),
      );
    }
    grid.push(next);
  }
  const result = {
    substitutions: 0,
    deletions: 0,
    insertions: 0,
    total: grid[expected.length][actual.length],
    referenceCount: expected.length,
  };
  let row = expected.length;
  let column = actual.length;
  while (row || column) {
    if (
      row &&
      column &&
      grid[row][column] ===
        grid[row - 1][column - 1] +
          Number(expected[row - 1] !== actual[column - 1])
    ) {
      result.substitutions += Number(expected[--row] !== actual[--column]);
    } else if (row && grid[row][column] === grid[row - 1][column] + 1) {
      result.deletions++;
      row--;
    } else {
      result.insertions++;
      column--;
    }
  }
  return result;
}

export function accuracy(sample, text) {
  const expected = normalize(sample.lines.join(' '));
  const observed = normalize(text);
  const locale = sample.models.includes('jpn')
    ? 'ja'
    : sample.models.includes('kor')
      ? 'ko'
      : 'en';
  const segmenter = new Intl.Segmenter(locale, { granularity: 'word' });
  const tokens = (value) =>
    Array.from(segmenter.segment(value))
      .filter((entry) => entry.isWordLike)
      .map((entry) => entry.segment);
  const symbols = (value) =>
    [...value.matchAll(/[\p{N}\p{P}\p{Sc}]/gu)].map(([character]) => character);
  return {
    characters: edits([...expected], [...observed]),
    rawCharacters: edits([...sample.lines.join('\n')], [...text.trim()]),
    tokens: edits(tokens(expected), tokens(observed)),
    symbols: edits(symbols(expected), symbols(observed)),
  };
}
