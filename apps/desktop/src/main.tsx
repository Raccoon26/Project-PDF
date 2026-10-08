import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AppShell, type ViewerRuntime } from '@pdf/ui';
import { isTauri } from '@tauri-apps/api/core';
import { chooseNative, listenNativeDrops } from './native-source';
import { nativeSaveTarget, listenNativeClose } from './native-output';
const runtime: ViewerRuntime = {
  saveTarget: nativeSaveTarget,
  createMutationEngine: async () =>
    new (await import('@pdf/mutation')).WorkerMutationEngine(),
  ...(isTauri() ? { listenClose: listenNativeClose } : {}),
  choose: chooseNative,
  ...(isTauri() ? { listenDrops: listenNativeDrops } : {}),
  createEngine: async () => {
    const { PdfJsEngine } = await import('@pdf/pdfjs');
    return new PdfJsEngine(new URL('/pdf-assets/', window.location.href).href);
  },
};
import '@pdf/ui/styles.css';
const root = document.getElementById('root');
if (!root) throw new Error('Missing app root');
createRoot(root).render(
  <StrictMode>
    <AppShell platform="desktop" runtime={runtime} />
  </StrictMode>,
);
