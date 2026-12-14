// Copy only bundled PDF.js decoding/font assets; no CDN or runtime document endpoint.
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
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
