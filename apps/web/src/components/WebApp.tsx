import { AppShell, type ViewerRuntime } from '@pdf/ui';
import { BrowserFileSource } from '@pdf/platform-browser';
import type { Locale } from '@pdf/i18n';
const runtime: ViewerRuntime = {
  fromFile: (file) => new BrowserFileSource(file),
  createEngine: async () => {
    const { PdfJsEngine } = await import('@pdf/pdfjs');
    return new PdfJsEngine(new URL('/pdf-assets/', window.location.href).href);
  },
};
export default function WebApp({ locale }: { locale: Locale }) {
  return <AppShell platform="web" initialLocale={locale} runtime={runtime} />;
}
