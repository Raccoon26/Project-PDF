import {
  PDFArray,
  PDFCatalog,
  PDFContext,
  PDFDict,
  PDFName,
  PDFObjectCopier,
  PDFPageLeaf,
  PDFPageTree,
  PDFWriter,
  StandardFonts,
} from 'pdf-lib';
import { RedactionError } from '@pdf/pdf-core';
import type { CompressionPdf } from './compression-parser';
import { name } from './compression-streams';

export const redactionBatchSize = 48;
const pageKeys = new Set([
  'Type',
  'Parent',
  'Contents',
  'Resources',
  'Annots',
  'MediaBox',
  'CropBox',
  'BleedBox',
  'TrimBox',
  'ArtBox',
  'Rotate',
  'UserUnit',
]);
const fontKeys = new Set(['Type', 'Subtype', 'Name', 'BaseFont', 'Encoding']);
const standardFonts = new Set<string>(Object.values(StandardFonts));

/** Limit the isolated path to pages with no document links or special resources. */
export function canBatchRedaction(
  pdf: CompressionPdf,
  indexes: readonly number[],
) {
  if (
    indexes.length <= redactionBatchSize ||
    pdf.catalog
      .keys()
      .some((key) => key !== name('Type') && key !== name('Pages'))
  )
    return false;
  return indexes.every((index) => {
    const page = pdf.pages[index];
    if (
      !(page instanceof PDFPageLeaf) ||
      page.keys().some((key) => !pageKeys.has(key.decodeText()))
    )
      return false;
    const annots = page.lookup(name('Annots'));
    if (annots && (!(annots instanceof PDFArray) || annots.size()))
      return false;
    const resources = page.Resources();
    return (
      !!resources &&
      resources.entries().every(([key, value]) => {
        const table = pdf.context.lookup(value);
        if (!(table instanceof PDFDict)) return false;
        if (key === name('XObject') || key === name('ExtGState'))
          return !table.keys().length;
        return (
          key === name('Font') &&
          table.entries().every(([, ref]) => {
            const font = pdf.context.lookup(ref);
            if (!(font instanceof PDFDict)) return false;
            const base = font.lookup(name('BaseFont'));
            return (
              base instanceof PDFName &&
              standardFonts.has(base.decodeText()) &&
              font.lookup(name('Type')) === name('Font') &&
              font.lookup(name('Subtype')) === name('Type1') &&
              font
                .entries()
                .every(
                  ([key, value]) =>
                    fontKeys.has(key.decodeText()) && value instanceof PDFName,
                )
            );
          })
        );
      })
    );
  });
}

export async function writeRedactionBatch(
  pdf: CompressionPdf,
  indexes: readonly number[],
) {
  const context = PDFContext.create();
  const tree = PDFPageTree.withContext(context);
  const treeRef = context.register(tree);
  context.trailerInfo.Root = context.register(
    PDFCatalog.withContextAndPages(context, treeRef),
  );
  const copier = PDFObjectCopier.for(pdf.context, context);
  for (const index of indexes) {
    const page = copier.copy(pdf.pages[index] as PDFPageLeaf);
    page.setParent(treeRef);
    tree.pushLeafNode(context.register(page));
  }
  const bytes = await PDFWriter.forContext(context, 512).serializeToBuffer();
  bytes[7] = pdf.version.charCodeAt(7);
  return bytes;
}

/** Keep the source page tree and all page keys other than the two edited entries. */
export function replaceBatchContents(
  target: CompressionPdf,
  batch: CompressionPdf,
  indexes: readonly number[],
) {
  if (batch.pages.length !== indexes.length)
    throw new RedactionError('residue');
  const copier = PDFObjectCopier.for(batch.context, target.context);
  for (const [local, index] of indexes.entries()) {
    const page = batch.pages[local]!;
    const destination = target.pages[index]!;
    for (const key of [name('Resources'), name('Contents')]) {
      const value = page.get(key);
      if (!value) throw new RedactionError('residue');
      destination.set(key, copier.copy(value));
    }
  }
}
