import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

test('measures local security round trips, authorization and Worker cleanup', async ({
  page,
  browser,
}, info) => {
  test.setTimeout(240_000);
  const cdp = await browser.newBrowserCDPSession();
  async function resources() {
    const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
    const ids = processInfo
      .map(({ id }) => id)
      .filter((id) => Number.isSafeInteger(id) && id > 0);
    return {
      cpuSeconds: processInfo.reduce(
        (sum, process) => sum + process.cpuTime,
        0,
      ),
      workingSetBytes:
        process.platform === 'win32' && ids.length
          ? Number(
              execFileSync(
                'pwsh.exe',
                [
                  '-NoProfile',
                  '-NonInteractive',
                  '-Command',
                  `(Get-Process -Id ${ids.join(',')} -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum`,
                ],
                { windowsHide: true, encoding: 'utf8' },
              ).trim(),
            )
          : null,
    };
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.addInitScript(() => {
    const probe = { jobs: 0, peak: 0, blobUrls: new Set<string>() };
    Reflect.set(window, 'securityProbe', probe);
    const Native = window.Worker;
    window.Worker = class extends Native {
      private readonly tracked: boolean;
      constructor(url: URL | string, options?: WorkerOptions) {
        super(url, options);
        this.tracked = String(url).includes('document-security-worker');
        if (this.tracked) {
          probe.jobs++;
          probe.peak = Math.max(probe.peak, probe.jobs);
        }
      }
      override terminate() {
        if (this.tracked) probe.jobs--;
        super.terminate();
      }
    };
    const create = URL.createObjectURL.bind(URL);
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      const url = create(blob);
      probe.blobUrls.add(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      probe.blobUrls.delete(url);
      revoke(url);
    };
  });
  const external = new Set<string>();
  page.context().on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.hostname !== '127.0.0.1')
      external.add(url.origin);
  });
  const control = (id: string) =>
    page.locator(`[data-control="security.${id}"]`);
  const data = [];
  const user = 'synthetic-benchmark-opening';
  const owner = 'synthetic-benchmark-owner';
  for (const [pages, attachment, repetitions] of [
    [1, 0, 3],
    [100, 0, 3],
    [1000, 0, 3],
    [1, 1, 1],
    [100, 10, 1],
  ] as const) {
    const source = await PDFDocument.create();
    for (let i = 0; i < pages; i++) source.addPage();
    if (attachment)
      await source.attach(
        randomBytes(attachment * 1024 * 1024),
        'synthetic-payload.bin',
      );
    const input = Buffer.from(await source.save());
    for (let sample = 0; sample < repetitions; sample++) {
      await page.goto('/en/');
      await page.locator('[data-control="workspace.security"]').click();
      await expect(control('open')).toBeEnabled();
      const before = await resources();
      const started = performance.now();
      await control('file').setInputFiles({
        name: 'benchmark.pdf',
        mimeType: 'application/pdf',
        buffer: input,
      });
      await expect(control('encrypt')).toBeVisible({ timeout: 30_000 });
      const inspectMs = performance.now() - started;
      await control('user').fill(user);
      await control('repeat-user').fill(user);
      await control('owner').fill(owner);
      await control('repeat-owner').fill(owner);
      const pending = page.waitForEvent('download');
      const startedEncryption = performance.now();
      await control('encrypt').click();
      const encrypted = await pending;
      const encryptionMs = performance.now() - startedEncryption;
      const encryptedPath = await encrypted.path();
      const encryptedBytes = (await stat(encryptedPath)).size;
      const encryptedRam = (await resources()).workingSetBytes;
      await control('file').setInputFiles({
        name: 'protected.pdf',
        mimeType: 'application/pdf',
        buffer: await readFile(encryptedPath),
      });
      await expect(control('authenticate')).toBeEnabled();
      await control('current').fill(owner);
      const startedAuth = performance.now();
      await control('authenticate').click();
      await expect(control('decrypt')).toBeVisible({ timeout: 30_000 });
      const authenticateMs = performance.now() - startedAuth;
      await control('current').fill(owner);
      await control('decrypt').click();
      const plainPending = page.waitForEvent('download');
      const startedDecrypt = performance.now();
      await control('confirm-apply').click();
      const plain = await plainPending;
      const decryptMs = performance.now() - startedDecrypt;
      const after = await resources();
      await expect
        .poll(() =>
          page.evaluate(() => {
            const probe = Reflect.get(window, 'securityProbe');
            return [probe.jobs, probe.blobUrls.size];
          }),
        )
        .toEqual([0, 0]);
      const peakWorkers = await page.evaluate(() =>
        Number(Reflect.get(window, 'securityProbe').peak),
      );
      expect(peakWorkers).toBe(1);
      data.push({
        pages,
        attachment,
        sample,
        inputBytes: input.length,
        encryptedBytes,
        inspectMs,
        encryptionMs,
        authenticateMs,
        decryptMs,
        cpuSeconds: after.cpuSeconds - before.cpuSeconds,
        encryptedRam,
        afterRam: after.workingSetBytes,
        peakWorkers,
      });
      await plain.delete();
      await encrypted.delete();
    }
  }
  expect([...external]).toEqual([]);
  await writeFile(
    info.outputPath('security-metrics.json'),
    JSON.stringify(
      { browser: browser.version(), data, externalRequests: [...external] },
      null,
      2,
    ),
  );
});
