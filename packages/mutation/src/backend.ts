import {
  EncryptedPDFError,
  PDFArray,
  PDFDocument,
  PDFName,
  PDFObjectCopier,
  PDFPage,
  degrees,
} from 'pdf-lib';
import { MutationError, mutationPolicy, type LogicalPage } from '@pdf/pdf-core';
const rotation = (base: number, added: number): number =>
  (((base + added) % 360) + 360) % 360;
/** Deliberately conservative preservation gate. Reject document-wide structures we cannot remap. */
export async function loadEditable(bytes: Uint8Array): Promise<PDFDocument> {
  if (bytes.length > mutationPolicy.maxSourceBytes)
    throw new MutationError('memory-pressure');
  // Encrypted object streams can fail parsing before pdf-lib reaches its Encrypt check.
  // Scan bounded overlapping windows for the explicit encryption dictionary reference first.
  const decoder = new TextDecoder('latin1');
  for (let offset = 0; offset < bytes.length; offset += 65536) {
    if (
      /\/Encrypt\s+(?:[0-9]+\s+[0-9]+\s+R|<<)/.test(
        decoder.decode(
          bytes.subarray(offset, Math.min(bytes.length, offset + 65664)),
        ),
      )
    )
      throw new MutationError('encrypted');
  }
  let pdf: PDFDocument;
  try {
    pdf = await PDFDocument.load(bytes, {
      updateMetadata: false,
      throwOnInvalidObject: true,
      capNumbers: false,
    });
  } catch (error) {
    if (error instanceof EncryptedPDFError)
      throw new MutationError('encrypted');
    throw new MutationError('invalid-pdf');
  }
  if (pdf.isEncrypted || pdf.context.trailerInfo.Encrypt)
    throw new MutationError('encrypted');
  const catalogAllowed = new Set([
    'Type',
    'Pages',
    'Metadata',
    'Lang',
    'Version',
  ]);
  if (pdf.catalog.keys().some((key) => !catalogAllowed.has(key.decodeText())))
    throw new MutationError('unsupported-feature');
  const pages = pdf.getPages();
  if (!pages.length || pages.length > mutationPolicy.maxPages)
    throw new MutationError('memory-pressure');
  for (const page of pages) {
    const annotations = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
    if (annotations && annotations.size() > 0)
      throw new MutationError('unsupported-feature');
    // Annotation/link destinations, form fields and structure trees need remapping before support.
    if (
      [
        'AA',
        'B',
        'StructParents',
        'PieceInfo',
        'PresSteps',
        'SeparationInfo',
      ].some((key) => page.node.has(PDFName.of(key)))
    )
      throw new MutationError('unsupported-feature');
    if (
      !Number.isFinite(page.getRotation().angle) ||
      page.getRotation().angle % 90
    )
      throw new MutationError('unsupported-feature');
  }
  return pdf;
}
export async function exportPages(
  bytes: Uint8Array,
  pages: readonly LogicalPage[],
  progress: (value: number) => void,
): Promise<Uint8Array<ArrayBuffer>> {
  const source = await loadEditable(bytes);
  progress(0.4);
  if (!pages.length || pages.length > mutationPolicy.maxPages)
    throw new MutationError('invalid-operation');
  if (
    pages.some(
      (p) =>
        !Number.isInteger(p.sourceIndex) ||
        p.sourceIndex < 0 ||
        p.sourceIndex >= source.getPageCount() ||
        ![0, 90, 180, 270].includes(p.rotation),
    )
  )
    throw new MutationError('invalid-operation');
  const output = await PDFDocument.create({ updateMetadata: false });
  const copier = PDFObjectCopier.for(source.context, output.context);
  if (source.context.trailerInfo.Info)
    output.context.trailerInfo.Info = copier.copy(
      source.context.trailerInfo.Info,
    );
  for (const key of ['Metadata', 'Lang', 'Version']) {
    const object = source.catalog.get(PDFName.of(key));
    if (object) output.catalog.set(PDFName.of(key), copier.copy(object));
  }
  const unique = [...new Set(pages.map((p) => p.sourceIndex))];
  const templates = await output.copyPages(source, unique);
  const byIndex = new Map(unique.map((index, i) => [index, templates[i]!]));
  for (let i = 0; i < pages.length; i++) {
    const logical = pages[i]!;
    // Clone each page dictionary, sharing copied content/resources. Duplicate rotations stay independent.
    const template = byIndex.get(logical.sourceIndex)!;
    const node = template.node.clone(output.context);
    const page = PDFPage.of(node, output.context.register(node), output);
    page.setRotation(
      degrees(rotation(template.getRotation().angle, logical.rotation)),
    );
    output.addPage(page);
    if (i % 32 === 0) {
      progress(0.45 + (0.25 * i) / pages.length);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }
  const result = await output.save({ objectsPerTick: 32 });
  progress(0.85);
  if (result.byteLength > mutationPolicy.maxOutputBytes)
    throw new MutationError('memory-pressure');
  try {
    const verified = await PDFDocument.load(result, {
      updateMetadata: false,
      throwOnInvalidObject: true,
    });
    if (verified.getPageCount() !== pages.length) throw new Error();
    for (let i = 0; i < pages.length; i++) {
      const actual = verified.getPage(i),
        original = source.getPage(pages[i]!.sourceIndex);
      if (
        actual.getRotation().angle !==
          rotation(original.getRotation().angle, pages[i]!.rotation) ||
        actual.getWidth() !== original.getWidth() ||
        actual.getHeight() !== original.getHeight() ||
        Boolean(actual.node.Contents()) !== Boolean(original.node.Contents())
      )
        throw new Error();
    }
  } catch {
    throw new MutationError('invalid-output');
  }
  progress(1);
  return result as Uint8Array<ArrayBuffer>;
}
