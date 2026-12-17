import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const [npmPath, cargoPath, destination] = process.argv.slice(2);
const readJson = async (path) =>
  JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''));
const npm = await readJson(npmPath);
const cargo = await readJson(cargoPath);
const sources = [];
const require = createRequire(import.meta.url);
sources.push({
  name: 'npm @wasm-zoo/qpdf 0.1.2 (QPDF 12.4.3)',
  license: 'Apache-2.0 and accompanying notices',
  source: 'https://www.npmjs.com/package/@wasm-zoo/qpdf/v/0.1.2',
  path: dirname(require.resolve('@wasm-zoo/qpdf/qpdf-core.wasm')),
});
for (const report of Object.values(npm).flat()) {
  for (const path of report.paths) {
    const pkg = await readJson(join(path, 'package.json'));
    sources.push({
      name: `npm ${pkg.name} ${pkg.version}`,
      license: report.license,
      source: `https://www.npmjs.com/package/${pkg.name}/v/${pkg.version}`,
      path,
    });
  }
}

const desktop = cargo.packages.find(
  ({ name, source }) => name === 'pdf-desktop' && source === null,
);
if (!desktop) throw new Error('The native desktop package is absent.');
const nodes = new Map(cargo.resolve.nodes.map((node) => [node.id, node]));
const included = new Set();
const pending = [desktop.id];
while (pending.length) {
  const id = pending.pop();
  if (included.has(id)) continue;
  included.add(id);
  for (const dep of nodes.get(id).deps) {
    if (dep.dep_kinds.some(({ kind }) => kind !== 'dev')) pending.push(dep.pkg);
  }
}
for (const pkg of cargo.packages) {
  if (!pkg.source || !included.has(pkg.id)) continue;
  if (!pkg.license && !pkg.license_file) {
    throw new Error(`No license declared for ${pkg.name} ${pkg.version}`);
  }
  sources.push({
    name: `Cargo ${pkg.name} ${pkg.version}`,
    license: pkg.license ?? pkg.license_file,
    source: `https://crates.io/crates/${pkg.name}/${pkg.version}`,
    path: dirname(pkg.manifest_path),
    licenseFile: pkg.license_file,
  });
}

const packageList = new Map();
const texts = new Map();
const matchesNotice = /^(?:licen[cs]e|copying|copyright|notice)(?:[._ -].*)?$/i;
async function addText(path) {
  const text = (await readFile(path, 'utf8')).replace(/^\uFEFF/, '').trim();
  const id = createHash('sha256').update(text).digest('hex');
  texts.set(id, text);
  return id;
}
for (const { name, license, source, path, licenseFile } of sources) {
  const entry = packageList.get(name) ?? { license, source, files: new Set() };
  packageList.set(name, entry);
  for (const file of await readdir(path, { withFileTypes: true })) {
    if (file.isFile() && matchesNotice.test(file.name)) {
      entry.files.add(await addText(join(path, file.name)));
    }
    if (file.isDirectory() && /^licenses?$/i.test(file.name)) {
      for (const item of await readdir(join(path, file.name), {
        withFileTypes: true,
      })) {
        if (item.isFile())
          entry.files.add(await addText(join(path, file.name, item.name)));
      }
    }
  }
  if (licenseFile) entry.files.add(await addText(join(path, licenseFile)));
}
for (const [name, file, source] of [
  ['Noto CJK', 'NOTO_LICENSE.txt', 'https://github.com/notofonts/noto-cjk'],
  [
    'Noto CJK notice',
    'NOTO_NOTICE.txt',
    'https://github.com/notofonts/noto-cjk',
  ],
  [
    'Liberation fonts',
    'LIBERATION_LICENSE.txt',
    'https://github.com/liberationfonts/liberation-fonts',
  ],
]) {
  packageList.set(name, {
    license: 'See accompanying text',
    source,
    files: new Set([
      await addText(new URL(`../assets/fonts/${file}`, import.meta.url)),
    ]),
  });
}
packageList.set('PDFium and EmbedPDF runtime', {
  license: 'BSD-3-Clause and Apache-2.0',
  source:
    'https://github.com/embedpdf/runtime/blob/4e1acb1cf86b755e852b53fe590a7241fb3484ca/LICENSE',
  files: new Set([
    await addText(
      new URL(
        '../assets/licenses/PDFIUM_EMBEDPDF_LICENSE.txt',
        import.meta.url,
      ),
    ),
  ]),
});
packageList.set(
  'Tesseract.js 7.0.0 OCR and tessdata_fast 4.1.0 English, Japanese, Korean and vertical Japanese models',
  {
    license: 'Apache-2.0 and bundled component notices',
    source:
      'https://github.com/naptha/tesseract.js/tree/v7.0.0 and https://github.com/tesseract-ocr/tessdata_fast/tree/65727574dfcd264acbb0c3e07860e4e9e9b22185',
    files: new Set([
      await addText(new URL('../assets/ocr/LICENSE', import.meta.url)),
      await addText(new URL('../assets/ocr/THIRD-PARTY.txt', import.meta.url)),
      await addText(
        new URL(
          '../node_modules/tesseract.js/dist/worker.min.js.LICENSE.txt',
          import.meta.url,
        ),
      ),
    ]),
  },
);

const lines = [
  'PDFNeko Windows Beta third-party notices',
  'Upstream source links identify the corresponding versions of the bundled dependencies.',
  'Microsoft WebView2 Evergreen and the Visual C++ Runtime retain their Microsoft terms.',
  'https://learn.microsoft.com/microsoft-edge/webview2/concepts/distribution',
  '',
];
for (const name of [...packageList.keys()].sort()) {
  const { license, source, files } = packageList.get(name);
  lines.push(name, `  License: ${license}`, `  Upstream source: ${source}`);
  for (const id of [...files].sort()) lines.push(`  Notice ${id}`);
}
for (const id of [...texts.keys()].sort()) {
  lines.push('', `--- Notice ${id} ---`, texts.get(id));
}
await writeFile(destination, lines.join('\n') + '\n');
