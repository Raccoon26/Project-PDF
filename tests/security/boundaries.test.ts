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
it('keeps native privileges empty and production CSP strict', () => {
  const capability = JSON.parse(
    readFileSync('apps/desktop/src-tauri/capabilities/main.json', 'utf8'),
  );
  const config = JSON.parse(
    readFileSync('apps/desktop/src-tauri/tauri.conf.json', 'utf8'),
  );
  expect(capability.permissions).toEqual([]);
  expect(capability.remote).toBeUndefined();
  expect(config.app.security.csp).not.toMatch(
    /unsafe-inline|unsafe-eval|https?:\/\/(?!ipc\.localhost)/,
  );
  expect(config.app.security.csp).toContain("frame-src 'none'");
  expect(config.plugins).toBeUndefined();
});
