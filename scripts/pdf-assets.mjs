// Copy only bundled PDF.js decoding/font assets; no CDN or runtime document endpoint.
import { cp, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { createRequire } from 'node:module';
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
