import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import {
  boundaryViolations,
  checkRepositoryBoundaries,
} from '../../scripts/check-boundaries.mjs';
it('rejects network entry points and dependencies in local core', () => {
  expect(
    boundaryViolations(
      "import { x } from '@pdf/network'; fetch('https://example.test');",
    ),
  ).toHaveLength(2);
  expect(boundaryViolations("globalThis.fetch('/upload')")).toHaveLength(1);
  expect(boundaryViolations("import('node:https')")).toHaveLength(1);
  expect(checkRepositoryBoundaries()).toEqual([]);
});
it('restricts native privileges to the main window and keeps executable CSP strict', () => {
  const capability = JSON.parse(
    readFileSync('apps/desktop/src-tauri/capabilities/main.json', 'utf8'),
  );
  const config = JSON.parse(
    readFileSync('apps/desktop/src-tauri/tauri.conf.json', 'utf8'),
  );
  expect(capability.permissions).toEqual([
    'allow-choose-pdf',
    'allow-open-web-link',
    'allow-read-pdf-range',
    'allow-close-pdf',
    'core:event:allow-listen',
    'core:event:allow-unlisten',
    'allow-choose-output',
    'allow-write-output',
    'allow-finish-output',
    'core:window:allow-destroy',
    'allow-choose-batch',
    'allow-write-batch',
    'allow-finish-batch',
    'allow-choose-pdfs',
    'allow-choose-images',
  ]);
  expect(capability.windows).toEqual(['main']);
  expect(capability.remote).toBeUndefined();
  expect(config.app.security.csp).not.toMatch(
    /(?<!wasm-)unsafe-eval|https?:\/\/(?!ipc\.localhost)/,
  );
  expect(config.app.security.csp).toContain("frame-src 'none'");
  expect(config.app.security.csp).toContain(
    "script-src 'self' 'wasm-unsafe-eval'",
  );
  expect(config.app.security.csp).toContain(
    "style-src 'self'; style-src-attr 'unsafe-inline'",
  );
  expect(config.app.security.csp).toContain("worker-src 'self'");
  expect(config.plugins).toBeUndefined();
});
