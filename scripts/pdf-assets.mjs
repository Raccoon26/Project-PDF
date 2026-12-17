// Copy only bundled PDF.js decoding/font assets; no CDN or runtime document endpoint.
import { createHash } from 'node:crypto';
import {
  cp,
  lstat,
  mkdir,
  readFile,
  realpath,
  rmdir,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const source = dirname(require.resolve('pdfjs-dist/package.json'));
const destination = resolve(process.argv[2] ?? 'public/pdf-assets');
await mkdir(destination, { recursive: true });
for (const directory of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  await cp(resolve(source, directory), resolve(destination, directory), {
    recursive: true,
  });
}
await cp(resolve(source, 'LICENSE'), resolve(destination, 'LICENSE'));
// Licensed local editor fonts are lazy-loaded by the text tools, never a font service.
await cp(
  fileURLToPath(new URL('../assets/fonts/', import.meta.url)),
  resolve(destination, 'editor-fonts'),
  { recursive: true },
);

const qpdf = dirname(require.resolve('@wasm-zoo/qpdf/qpdf-core.wasm'));
const security = resolve(destination, 'security');
await mkdir(security, { recursive: true });
for (const [file, hash] of [
  [
    'qpdf-core.js',
    '8feb5a82110e531b736869491471ac634a0016961077c9105048a88b6e7d94e0',
  ],
  [
    'qpdf-core.wasm',
    '9d44c99cc46f95f8f6aac5d5a370123218ad534f9ad4d656aae87e679785b40d',
  ],
]) {
  const bytes = await readFile(resolve(qpdf, file));
  if (createHash('sha256').update(bytes).digest('hex') !== hash) {
    throw new Error(`Unexpected PDF security runtime asset ${file}`);
  }
  if (file.endsWith('.wasm')) await writeFile(resolve(security, file), bytes);
  else {
    // Serve the bare loader in our own Worker. The package wrapper uses a Blob Worker.
    await writeFile(
      resolve(security, 'qpdf-core.mjs'),
      `${bytes.toString('utf8')}\nexport default createQpdfCore;\n`,
    );
  }
}
for (const file of [
  'LICENSES',
  'LICENSE',
  'LICENSE.wasm-zoo.txt',
  'BUILDINFO.txt',
]) {
  await cp(resolve(qpdf, file), resolve(security, file), { recursive: true });
}

const mutationRequire = createRequire(
  new URL('../packages/mutation/package.json', import.meta.url),
);
const pdfiumBinary = mutationRequire.resolve(
  '@embedpdf/engine-runtime-wasm32/embedpdf.wasm',
);
const pdfium = resolve(dirname(pdfiumBinary), '..');
const redaction = resolve(destination, 'redaction');
await mkdir(redaction, { recursive: true });
const redactionBinary = await readFile(pdfiumBinary);
if (
  createHash('sha256').update(redactionBinary).digest('hex') !==
  'dde08fd23e7852d8b83748feffb10c806106eb2f4be883733789a996f12dd01c'
) {
  throw new Error('Unexpected PDF redaction runtime asset');
}
for (const file of ['LICENSE', 'NOTICE.md']) {
  await cp(resolve(pdfium, file), resolve(redaction, file));
}
await cp(
  fileURLToPath(
    new URL('../assets/licenses/PDFIUM_EMBEDPDF_LICENSE.txt', import.meta.url),
  ),
  resolve(redaction, 'PDFIUM_EMBEDPDF_LICENSE.txt'),
);

// The Worker, WebAssembly and every supported model are served by the application origin.
const tess = dirname(require.resolve('tesseract.js/package.json'));
const tessCore = dirname(require.resolve('tesseract.js-core/package.json'));
const model = fileURLToPath(new URL('../assets/ocr/', import.meta.url));
const ocr = resolve(destination, 'ocr/tesseract-7.0.0-multilingual-4.1.0');
const previousOcr = resolve(destination, 'ocr/tesseract-7.0.0-eng-4.1.0');
const previousExists = await lstat(previousOcr).catch((error) => {
  if (error.code !== 'ENOENT') throw error;
});
if (
  previousExists &&
  (!previousExists.isDirectory() ||
    (await realpath(previousOcr)) !== previousOcr)
)
  throw new Error('Unexpected legacy OCR asset directory');
await mkdir(ocr, { recursive: true });
for (const [sourceFile, name, sha256] of [
  [
    resolve(tess, 'dist/worker.min.js'),
    'worker.min.js',
    '576b7df7e3393e137e51849357c9adb53fe7ac1bb69bfa06cf3d61520f182c6d',
  ],
  [
    resolve(tess, 'dist/worker.min.js.LICENSE.txt'),
    'worker.min.js.LICENSE.txt',
    '45f54171aeaa1d10c0c1a66f374b7bba1f02472b1487fbe892eec04f840002ac',
  ],
  [
    resolve(tessCore, 'tesseract-core-lstm.js'),
    'tesseract-core-lstm.js',
    '6510efc4e8b45c5465df30679b9911ffe0071cd2ee982fa064e6f5136ef2de85',
  ],
  [
    resolve(tessCore, 'tesseract-core-lstm.wasm'),
    'tesseract-core-lstm.wasm',
    '66b17df6e20c5329a17ffa9c202a47eaa3e32500b253d4c7f38e7f2bc01457c3',
  ],
  [
    resolve(model, 'eng.traineddata'),
    'eng.traineddata',
    '7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2',
  ],
  [
    resolve(model, 'jpn.traineddata'),
    'jpn.traineddata',
    '1f5de9236d2e85f5fdf4b3c500f2d4926f8d9449f28f5394472d9e8d83b91b4d',
  ],
  [
    resolve(model, 'kor.traineddata'),
    'kor.traineddata',
    '6b85e11d9bbf07863b97b3523b1b112844c43e713df8b66418a081fd1060b3b2',
  ],
  [
    resolve(model, 'jpn_vert.traineddata'),
    'jpn_vert.traineddata',
    'bf1e2640954691797e2dc14f38533e601b59ee37958698ae0f0b81dc6f09c71b',
  ],
  [
    resolve(model, 'LICENSE'),
    'LICENSE',
    'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30',
  ],
  [
    resolve(model, 'THIRD-PARTY.txt'),
    'THIRD-PARTY.txt',
    '2951be884a73cc5f87d4a95b2b720a52ecf3bdb250639b2ad31ccb80f3ac9d9c',
  ],
]) {
  const bytes = await readFile(sourceFile);
  if (createHash('sha256').update(bytes).digest('hex') !== sha256)
    throw new Error(`Unexpected OCR runtime asset ${name}`);
  await writeFile(resolve(ocr, name), bytes);
  if (previousExists) {
    const path = resolve(previousOcr, name);
    const entry = await lstat(path).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (entry) {
      if (!entry.isFile() || !bytes.equals(await readFile(path)))
        throw new Error(`Unexpected legacy OCR runtime asset ${name}`);
      await unlink(path);
    }
  }
}
if (previousExists) await rmdir(previousOcr);
