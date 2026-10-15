import type { FontProvider } from './text-layout';
import type { PDFDocument } from 'pdf-lib';
import type { CompatibilityWarning, LogicalPage } from '@pdf/pdf-core';
import { inspectCompatibility } from './compatibility';
import { composePdf } from './composition-backend';
import { loadLocalPdf } from './load-pdf';
/** The same capability gate and object serializer serve page management and composition. */
export async function loadEditable(bytes: Uint8Array): Promise<PDFDocument> {
  const pdf = await loadLocalPdf(bytes);
  inspectCompatibility(pdf);
  return pdf;
}
export async function exportPages(
  bytes: Uint8Array,
  pages: readonly LogicalPage[],
  progress: (value: number) => void,
  warnings: (value: readonly CompatibilityWarning[]) => void = () => {},
  provideFont?: FontProvider,
): Promise<Uint8Array<ArrayBuffer>> {
  const pdf = await loadLocalPdf(bytes);
  const compatibility = inspectCompatibility(pdf);
  const result = await composePdf(
    [{ id: 'document', name: '', pdf, compatibility }],
    pages.map((page) =>
      page.kind === 'source' ? { ...page, sourceId: 'document' } : page,
    ),
    '',
    progress,
    provideFont,
  );
  warnings(result.warnings);
  return result.bytes;
}
