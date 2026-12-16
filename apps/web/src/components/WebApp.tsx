import { AppShell, type ViewerRuntime } from '@pdf/ui';
import {
  BrowserFileSource,
  BrowserOcrEngine,
  browserSaveTarget,
  browserBatchSaveTarget,
  browserSignatureLibrary,
} from '@pdf/platform-browser';
import type { Locale } from '@pdf/i18n';
const runtime: ViewerRuntime = {
  createOcrEngine: () => new BrowserOcrEngine(),
  createRedactionEngine: async () =>
    new (await import('@pdf/mutation')).WorkerRedactionEngine(),
  createDocumentSecurityEngine: async () =>
    new (await import('@pdf/mutation')).WorkerDocumentSecurityEngine(),
  createCompressionEngine: async () =>
    new (await import('@pdf/mutation')).WorkerCompressionEngine(),
  signatureLibrary: browserSignatureLibrary,
  conversion: {
    createEngine: async () =>
      (await import('@pdf/mutation')).imageConversionEngine,
    batchSaveTarget: browserBatchSaveTarget,
  },
  composition: {
    batchSaveTarget: browserBatchSaveTarget,
    createCompositionEngine: async () =>
      new (await import('@pdf/mutation')).WorkerCompositionEngine(),
  },
  saveTarget: browserSaveTarget,
  createTextEditor: async () =>
    new (await import('@pdf/mutation')).LocalTextEditor(),
  createMutationEngine: async () =>
    new (await import('@pdf/mutation')).WorkerMutationEngine(),
  fromFile: (file) => new BrowserFileSource(file),
  createEngine: async () => {
    const { PdfJsEngine } = await import('@pdf/pdfjs');
    return new PdfJsEngine(new URL('/pdf-assets/', window.location.href).href);
  },
};
export default function WebApp({
  locale,
  tool,
}: {
  locale: Locale;
  tool?: 'compress';
}) {
  return (
    <AppShell
      platform="web"
      initialLocale={locale}
      {...(tool ? { initialTool: tool } : {})}
      runtime={runtime}
    />
  );
}
