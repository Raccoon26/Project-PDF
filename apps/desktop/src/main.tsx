import { chooseNativeImages, listenImageDrops } from './native-source';
import { nativeBatchSaveTarget } from './native-batch';
import { StrictMode } from 'react';
import appConfig from '../src-tauri/tauri.conf.json';
import { createRoot } from 'react-dom/client';
import { AppShell, type ViewerRuntime } from '@pdf/ui';
import { invoke, isTauri } from '@tauri-apps/api/core';
import {
  chooseNative,
  chooseNativeObjectImage,
  readNativeObjectImage,
  listenNativeDrops,
  chooseNativeMany,
  listenNativeManyDrops,
} from './native-source';
import { nativeSaveTarget, listenNativeClose } from './native-output';
import {
  BrowserOcrEngine,
  browserSignatureLibrary,
} from '@pdf/platform-browser';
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
        chooseObjectImages: chooseNativeObjectImage,
        readDroppedImage: readNativeObjectImage,
        openExternalLink: (url) => invoke<void>('open_web_link', { url }),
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
    <AppShell
      platform="desktop"
      runtime={runtime}
      appVersion={appConfig.version}
    />
  </StrictMode>,
);
