import { chooseNativeImages, listenImageDrops } from './native-source';
import { nativeBatchSaveTarget } from './native-batch';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AppShell, type ViewerRuntime } from '@pdf/ui';
import { isTauri } from '@tauri-apps/api/core';
import {
  chooseNative,
  listenNativeDrops,
  chooseNativeMany,
  listenNativeManyDrops,
} from './native-source';
import { nativeSaveTarget, listenNativeClose } from './native-output';
const runtime: ViewerRuntime = {
  conversion: {
    createEngine: async () =>
      (await import('@pdf/mutation')).imageConversionEngine,
    batchSaveTarget: nativeBatchSaveTarget,
    chooseImages: chooseNativeImages,
    ...(isTauri() ? { listenImageDrops } : {}),
  },
  composition: {
    batchSaveTarget: nativeBatchSaveTarget,
    createCompositionEngine: async () =>
      new (await import('@pdf/mutation')).WorkerCompositionEngine(),
    chooseMany: chooseNativeMany,
    ...(isTauri() ? { listenManyDrops: listenNativeManyDrops } : {}),
  },
  saveTarget: nativeSaveTarget,
  ...(isTauri()
    ? {
        chooseObjectImages: (title, context) =>
          chooseNativeImages(title, context, {
            perFile: 20 * 1024 * 1024,
            total: Math.min(
              64 * 1024 * 1024,
              context.budget.maxMemoryBytes / 3,
            ),
            maxFiles: 1,
          }),
      }
    : {}),
  createTextEditor: async () =>
    new (await import('@pdf/mutation')).LocalTextEditor(),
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
