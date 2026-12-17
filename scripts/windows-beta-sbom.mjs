import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

const [npmPath, cargoPath, manifestPath, frontend, binary, destination] =
  process.argv.slice(2);
const readJson = async (path) =>
  JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/u, ''));
const [npm, cargo, manifest] = await Promise.all(
  [npmPath, cargoPath, manifestPath].map(readJson),
);
const purl = (ecosystem, name, version) =>
  `pkg:${ecosystem}/${name.split('/').map(encodeURIComponent).join('/')}@${encodeURIComponent(version)}`;
const licenses = (name) => (name ? [{ license: { name } }] : undefined);
const sha256 = (content) => [{ alg: 'SHA-256', content }];
const components = new Map();

for (const entries of Object.values(npm)) {
  for (const entry of entries) {
    for (const path of entry.paths) {
      const pkg = await readJson(join(path, 'package.json'));
      const ref = purl('npm', pkg.name, pkg.version);
      components.set(ref, {
        'bom-ref': ref,
        type: 'library',
        name: pkg.name,
        version: pkg.version,
        purl: ref,
        licenses: licenses(entry.license),
      });
    }
  }
}

const desktop = cargo.packages.find(
  ({ name, source }) => name === 'pdf-desktop' && !source,
);
if (!desktop) throw new Error('The native desktop package is absent.');
const nodes = new Map(cargo.resolve.nodes.map((node) => [node.id, node]));
const packages = new Map(cargo.packages.map((pkg) => [pkg.id, pkg]));
const visited = new Set();
const pending = [desktop.id];
while (pending.length) {
  const id = pending.pop();
  if (visited.has(id)) continue;
  visited.add(id);
  const pkg = packages.get(id);
  if (pkg.source) {
    const ref = purl('cargo', pkg.name, pkg.version);
    components.set(ref, {
      'bom-ref': ref,
      type: 'library',
      name: pkg.name,
      version: pkg.version,
      purl: ref,
      licenses: licenses(pkg.license ?? pkg.license_file),
    });
  }
  for (const dependency of nodes.get(id).deps) {
    if (dependency.dep_kinds.some(({ kind }) => kind === null))
      pending.push(dependency.pkg);
  }
}

async function fingerprint(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return sha256(hash.digest('hex'));
}

const application = await readFile(binary);
const buildMarker = Buffer.from('__TAURI_BUNDLE_TYPE_VAR_UNK');
const installedMarker = Buffer.from('__TAURI_BUNDLE_TYPE_VAR_NSS\0');
const marker = application.includes(buildMarker)
  ? buildMarker
  : installedMarker;
const start = application.indexOf(marker);
if (start === -1 || application.indexOf(marker, start + 1) !== -1)
  throw new Error('Unexpected Tauri bundle type marker in the desktop build.');
// The pinned Tauri bundler tags the embedded NSIS application as NSS. Its
// build output can still say UNK. Hash the installed payload without editing the file.
application.write('NSS', start + buildMarker.length - 3, 3, 'ascii');
components.set('file:desktop', {
  'bom-ref': 'file:desktop',
  type: 'file',
  name: basename(binary),
  hashes: sha256(createHash('sha256').update(application).digest('hex')),
});
const assetDirectory = join(frontend, 'pdf-assets');
for (const name of await readdir(assetDirectory, { recursive: true })) {
  const path = name.replaceAll('\\', '/');
  const ocrAsset =
    /^ocr\/[^/]+\/(?:worker\.min\.js|tesseract-core-lstm\.js|(?:eng|jpn|kor|jpn_vert)\.traineddata)$/u.test(
      path,
    );
  if (!ocrAsset && !/\.(?:wasm|ttf|otf|woff2|mjs)$/iu.test(name)) continue;
  components.set(`asset:${path}`, {
    'bom-ref': `asset:${path}`,
    type: 'file',
    name: `pdf-assets/${path}`,
    hashes: await fingerprint(join(assetDirectory, name)),
    ...(path.startsWith('ocr/') ? { licenses: licenses('Apache-2.0') } : {}),
  });
}
components.set('runtime:webview2', {
  'bom-ref': 'runtime:webview2',
  type: manifest.webview2InstallerSha256 ? 'file' : 'application',
  name: manifest.webview2InstallerSha256
    ? 'Microsoft WebView2 distribution installer'
    : 'Microsoft Edge WebView2 Evergreen Runtime',
  publisher: 'Microsoft',
  hashes: manifest.webview2InstallerSha256
    ? sha256(manifest.webview2InstallerSha256)
    : undefined,
});
components.set('runtime:vc', {
  'bom-ref': 'runtime:vc',
  type: 'library',
  name: 'Microsoft Visual C++ Runtime',
  publisher: 'Microsoft',
});

if (
  ![...components.keys()].some((key) => key.startsWith('pkg:npm/pdfjs-dist@'))
)
  throw new Error('The PDF.js package is absent from the desktop inventory.');

const report = {
  $schema: 'https://cyclonedx.org/schema/bom-1.6.schema.json',
  bomFormat: 'CycloneDX',
  specVersion: '1.6',
  serialNumber: `urn:uuid:${randomUUID()}`,
  version: 1,
  metadata: {
    component: {
      type: 'application',
      name: 'PDFNeko',
      version: manifest.version,
      hashes: sha256(manifest.sha256),
      properties: [
        { name: 'pdfneko:source-commit', value: manifest.commit },
        { name: 'pdfneko:target', value: manifest.target },
        { name: 'pdfneko:installer-mode', value: manifest.installMode },
      ],
    },
  },
  components: [...components]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, component]) => component),
  compositions: [{ aggregate: 'unknown' }],
};
await writeFile(destination, JSON.stringify(report, null, 2) + '\n', {
  flag: 'wx',
});
