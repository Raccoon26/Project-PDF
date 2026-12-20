import { expect, it } from 'vitest';
import {
  invisibleTextProof,
  matchesInvisibleTextProof,
} from './redaction-ocr-proof';
import type { RedactionGlyph } from './redaction-runtime';

const first: RedactionGlyph = {
  text: 'A',
  box: [30, 80, 50, 100],
  invisibleOrder: 2,
};
const second: RedactionGlyph = {
  text: '日',
  box: [150, 80, 170, 100],
  invisibleOrder: 3,
};

it('accepts geometric extraction reorder only with exact logical object order and retained positions', () => {
  const proof = invisibleTextProof([first, second])!;
  expect(matchesInvisibleTextProof(proof, [second, first])).toBe(true);
  expect(
    matchesInvisibleTextProof(proof, [{ ...second, invisibleOrder: 1 }, first]),
  ).toBe(false);
  expect(
    matchesInvisibleTextProof(proof, [
      first,
      { ...second, box: [151, 80, 171, 100] },
    ]),
  ).toBe(false);
  expect(
    matchesInvisibleTextProof(proof, [first, { ...second, text: '本' }]),
  ).toBe(false);
  expect(matchesInvisibleTextProof(proof, [first, second, second])).toBe(false);
  expect(matchesInvisibleTextProof(proof, [first])).toBe(false);
});

it('refuses the alternative proof for visible, nested or unlocated glyphs', () => {
  expect(
    invisibleTextProof([{ text: 'Visible', box: [0, 0, 1, 1] }]),
  ).toBeUndefined();
  expect(
    invisibleTextProof([{ text: 'Lost', invisibleOrder: 2 }]),
  ).toBeUndefined();
  expect(invisibleTextProof([{ text: ' ' }])).toBeUndefined();
});
