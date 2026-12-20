import type { RedactionGlyph } from './redaction-runtime';

export interface InvisibleTextProof {
  readonly text: string;
  readonly boxes: Float32Array;
}

/** PDFium can reorder surviving text geometrically after rewriting a page.
 * Require exact content-object order and a one-to-one physical glyph match
 * for invisible, top-level text before accepting that alternative proof. */
export function invisibleTextProof(
  glyphs: readonly RedactionGlyph[],
): InvisibleTextProof | undefined {
  const retained = glyphs.filter((glyph) => glyph.text.trim());
  if (
    !retained.length ||
    retained.some((glyph) => glyph.invisibleOrder === undefined || !glyph.box)
  )
    return undefined;
  const ordered = retained.sort(
    (a, b) => a.invisibleOrder! - b.invisibleOrder!,
  );
  const boxes = new Float32Array(ordered.length * 4);
  for (const [index, glyph] of ordered.entries())
    boxes.set(glyph.box!, index * 4);
  return { text: ordered.map((glyph) => glyph.text).join(''), boxes };
}

export function matchesInvisibleTextProof(
  expected: InvisibleTextProof,
  glyphs: readonly RedactionGlyph[],
): boolean {
  const actual = invisibleTextProof(glyphs);
  if (
    !actual ||
    actual.text !== expected.text ||
    actual.boxes.length !== expected.boxes.length
  )
    return false;
  // PDFium emits float32 coordinates; reserialization may round them by a
  // small fraction of a PDF point. This never permits neighboring glyphs.
  return actual.boxes.every(
    (value, index) => Math.abs(value - expected.boxes[index]!) <= 0.025,
  );
}
