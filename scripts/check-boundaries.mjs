import ts from 'typescript';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const forbiddenGlobals = new Set([
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  'EventSource',
  'WebTransport',
  'navigator',
  'window',
  'document',
]);
const forbiddenImports =
  /^(?:@pdf\/(?:network|ui)|(?:node:)?(?:https?|net|tls|dns)|axios|undici|@tauri-apps)/;
export function boundaryViolations(source, filename = 'source.ts') {
  const tree = ts.createSourceFile(
    filename,
    source,
    ts.ScriptTarget.Latest,
    true,
  );
  const violations = [];
  function visit(node) {
    if (ts.isIdentifier(node) && forbiddenGlobals.has(node.text))
      violations.push(`forbidden network/platform global: ${node.text}`);
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier) &&
      forbiddenImports.test(node.moduleSpecifier.text)
    )
      violations.push(`forbidden dependency: ${node.moduleSpecifier.text}`);
    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword
    )
      violations.push('dynamic imports require architecture review');
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return violations;
}
function sources(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory()
      ? sources(path)
      : /\.tsx?$/.test(path) && !/\.test\./.test(path)
        ? [path]
        : [];
  });
}
export function checkRepositoryBoundaries(root = process.cwd()) {
  const errors = [];
  for (const name of ['core', 'pdf-core', 'viewer']) {
    for (const file of sources(join(root, 'packages', name, 'src'))) {
      errors.push(
        ...boundaryViolations(readFileSync(file, 'utf8'), file).map(
          (error) => `${file}: ${error}`,
        ),
      );
    }
    const manifest = JSON.parse(
      readFileSync(join(root, 'packages', name, 'package.json'), 'utf8'),
    );
    for (const dependency of Object.keys(manifest.dependencies ?? {})) {
      if (
        dependency !== '@pdf/core' &&
        !(name === 'viewer' && dependency === '@pdf/pdf-core')
      )
        errors.push(`${name}: unreviewed dependency ${dependency}`);
    }
  }
  const network = JSON.parse(
    readFileSync(join(root, 'packages/network/package.json'), 'utf8'),
  );
  if (Object.keys(network.dependencies ?? {}).length)
    errors.push('network: dependency additions require isolation review');
  for (const file of sources(join(root, 'packages/network/src'))) {
    if (
      /@pdf\/(core|pdf-core|viewer|mutation|platform-browser|pdfjs)|@tauri-apps|node:fs/.test(
        readFileSync(file, 'utf8'),
      )
    )
      errors.push(`${file}: network must not access local document adapters`);
  }
  for (const file of sources(join(root, 'packages/ui/src'))) {
    if (
      /from\s+['"](?:pdfjs-dist|pdf-lib|@pdf\/(?:pdfjs|mutation)|@tauri-apps)/.test(
        readFileSync(file, 'utf8'),
      )
    )
      errors.push(`${file}: UI must depend on renderer/platform contracts`);
  }
  const rust = readFileSync(join(root, 'crates/pdf-domain/Cargo.toml'), 'utf8');
  if (/^\[.*dependencies.*\]/m.test(rust))
    errors.push('Rust domain dependency additions require isolation review');
  return errors;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const errors = checkRepositoryBoundaries();
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  } else console.log('Local core and network dependency boundaries passed.');
}
