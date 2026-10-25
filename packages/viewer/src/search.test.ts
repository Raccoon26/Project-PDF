import { describe, expect, it, vi } from 'vitest';
import { DocumentSearch, matchText } from './search';
import {
  calibrationFromRuler,
  displayChanged,
  estimatedPixelsPerMm,
  parseCalibration,
  printScale,
} from './print-size';
import { pageScale } from './policy';
import type { PdfTextPage } from '@pdf/pdf-core';
const content = (text: string): PdfTextPage => ({
  items: [{ text, eol: false }],
  bytes: text.length * 2,
  mount: () => {
    throw new Error('No DOM during search');
  },
});

it('coalesces burst progress without hiding the first match or final count', async () => {
  const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
  try {
    const search = new DocumentSearch(
      async () => content('hit'),
      () => 1000,
      () => {},
    );
    let publications = 0;
    search.subscribe(() => publications++);
    await search.find('hit');
    expect(search.getSnapshot()).toMatchObject({
      phase: 'complete',
      scanned: 1000,
      current: 0,
    });
    expect(search.getSnapshot().results).toHaveLength(1000);
    expect(publications).toBeLessThan(100);
  } finally {
    clock.mockRestore();
  }
});

it('allows a UI task to cancel a burst of cached pages even without elapsed-clock progress', async () => {
  const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
  try {
    let reads = 0;
    const search = new DocumentSearch(
      async () => {
        reads++;
        return content('hit');
      },
      () => 1000,
      () => {},
    );
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      channel.port2.close();
      search.cancel();
    };
    channel.port2.postMessage(null);
    await search.find('hit');
    expect(reads).toBeLessThan(1000);
    expect(search.getSnapshot().phase).toBe('cancelled');
  } finally {
    clock.mockRestore();
  }
});

it('bounds read-ahead to two, publishes in page order and keeps first-result progress', async () => {
  const release: (() => void)[] = [];
  const gates = Array.from(
    { length: 4 },
    () => new Promise<void>((resolve) => release.push(resolve)),
  );
  let active = 0,
    peak = 0;
  const search = new DocumentSearch(
    async (index) => {
      peak = Math.max(peak, ++active);
      await gates[index];
      active--;
      return content(`hit ${index}`);
    },
    () => 4,
    () => {},
    () => 2,
  );
  const pending = search.find('hit');
  expect(active).toBe(2);
  release[1]!();
  await Promise.resolve();
  expect(search.getSnapshot().scanned).toBe(0);
  release[0]!();
  await vi.waitFor(() => expect(search.getSnapshot().scanned).toBe(1));
  release[2]!();
  release[3]!();
  await pending;
  expect(search.getSnapshot().results.map((item) => item.page)).toEqual([
    0, 1, 2, 3,
  ]);
  expect(search.getSnapshot().phase).toBe('complete');
  expect(peak).toBe(2);
});

it('cancels both scheduled reads and observes out-of-order read failures', async () => {
  let cancelled = 0;
  const search = new DocumentSearch(
    (_index, signal) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener(
          'abort',
          () => {
            cancelled++;
            reject(new Error('cancelled'));
          },
          { once: true },
        );
      }),
    () => 10,
    () => {},
    () => 2,
  );
  const pending = search.find('hit');
  search.cancel();
  await pending;
  expect(cancelled).toBe(2);
  expect(search.getSnapshot().phase).toBe('cancelled');
  const failing = new DocumentSearch(
    async (index) => {
      if (index === 1) throw new Error('failed ahead of current page');
      return content('hit');
    },
    () => 2,
    () => {},
    () => 2,
  );
  await failing.find('hit');
  expect(failing.getSnapshot().phase).toBe('error');
  expect(failing.getSnapshot().scanned).toBe(1);
});
describe('local search offsets and bounded lifecycle', () => {
  it('matches item boundaries, multiline, case, fullwidth, ligatures and composed scripts without changing originals', () => {
    const items = [
      { text: 'HEL', eol: false },
      { text: 'LO world', eol: true },
      { text: '日本語 한국어 ＡＢＣ ﬁ e\u0301 가 123-45', eol: false },
    ];
    const before = JSON.stringify(items);
    expect(matchText(items, 'hello world 日本語')[0]).toEqual({
      start: { item: 0, offset: 0 },
      end: { item: 2, offset: 3 },
    });
    for (const query of ['한국어', 'abc', 'fi', 'é', '가', '123-45'])
      expect(matchText(items, query)).toHaveLength(1);
    expect(matchText(items, 'fi')[0]?.end.offset).toBe(
      matchText(items, 'fi')[0]!.start.offset + 1,
    );
    expect(JSON.stringify(items)).toBe(before);
    expect(matchText(items, '')).toEqual([]);
    expect(() => matchText([{ text: 'a a a', eol: false }], 'a', 2)).toThrow(
      'resource-limit',
    );
  });
  it('reports partial progress, navigates actual results, invalidates and releases on cancellation', async () => {
    let release: ((page: PdfTextPage) => void) | undefined;
    const navigated: number[] = [];
    const search = new DocumentSearch(
      (page) =>
        page === 0
          ? Promise.resolve(content('match'))
          : new Promise((resolve) => {
              release = resolve;
            }),
      () => 3,
      (p) => navigated.push(p),
    );
    const pending = search.find('match');
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(search.getSnapshot().phase).toBe('searching');
    expect(search.getSnapshot().scanned).toBe(1);
    expect(navigated).toEqual([1]);
    search.clear();
    release!(content('match'));
    await pending;
    expect(search.getSnapshot().results).toEqual([]);
    expect(search.getSnapshot().phase).toBe('idle');
  });
  it('completes all pages, wraps navigation and handles extraction failure honestly', async () => {
    const visited: number[] = [];
    const search = new DocumentSearch(
      async (i) => content(i % 2 ? 'absent' : 'hit'),
      () => 4,
      (p) => visited.push(p),
    );
    await search.find('hit');
    expect(search.getSnapshot().phase).toBe('complete');
    expect(search.getSnapshot().results.map((r) => r.page)).toEqual([0, 2]);
    search.move(-1);
    search.move(1);
    expect(visited).toEqual([1, 3, 1]);
    await search.find('nothing');
    expect(search.getSnapshot().results).toEqual([]);
    const failing = new DocumentSearch(
      async () => {
        throw new Error('corrupt');
      },
      () => 1,
      () => {},
    );
    await failing.find('x');
    expect(failing.getSnapshot().phase).toBe('error');
  });
});
describe('physical point calibration, separate from ordinary zoom', () => {
  const env = { width: 1920, height: 1080, ratio: 2, viewportScale: 1 };
  it('maps A4/A3/Letter/custom, rotated/Crop/UserUnit physical metrics without doubling UserUnit', () => {
    const calibration = calibrationFromRuler(
      80,
      100 * estimatedPixelsPerMm,
      env,
    )!;
    expect(calibration.pixelsPerMm).toBeCloseTo(estimatedPixelsPerMm * 1.25);
    for (const [width, height] of [
      [595.276, 841.89],
      [841.89, 1190.551],
      [612, 792],
      [300, 900],
      [841.89, 595.276],
      [200, 300],
      [600, 1200],
    ]) {
      const metrics = { width: width!, height: height!, rotation: 0 };
      expect(
        pageScale(
          metrics,
          { kind: 'print', pixelsPerMm: calibration.pixelsPerMm },
          800,
          600,
        ) * width!,
      ).toBeCloseTo((width! / 72) * 25.4 * calibration.pixelsPerMm);
    }
    expect(printScale(estimatedPixelsPerMm)).toBeCloseTo(4 / 3);
    expect(
      pageScale(
        { width: 595, height: 842, rotation: 0 },
        { kind: 'manual', scale: 1 },
        800,
        600,
      ),
    ).toBe(1);
    expect(parseCalibration(JSON.stringify(calibration))).toEqual(calibration);
  });
  it('rejects invalid persisted values and detects browser/OS/display scaling changes', () => {
    for (const raw of [null, 'bad', '{}', '{"version":1,"pixelsPerMm":999}'])
      expect(parseCalibration(raw)).toBeNull();
    for (const value of [0, NaN, Infinity, 501])
      expect(calibrationFromRuler(value, 378, env)).toBeNull();
    expect(displayChanged(env, { ...env, ratio: 2.5 })).toBe(true);
    expect(displayChanged(env, { ...env, viewportScale: 1.2 })).toBe(true);
    expect(displayChanged(env, { ...env, width: 2560 })).toBe(true);
    expect(displayChanged(env, { ...env })).toBe(false);
  });
});

it('normalizes a combining sequence spanning PDF items and cancels long normalization', async () => {
  const { matchTextAsync } = await import('./search');
  expect(
    matchText(
      [
        { text: 'e', eol: false },
        { text: '\u0301', eol: false },
      ],
      'é',
    ),
  ).toEqual([{ start: { item: 0, offset: 0 }, end: { item: 1, offset: 1 } }]);
  const abort = new AbortController();
  const pending = matchTextAsync(
    [{ text: 'a'.repeat(200_000), eol: false }],
    'b',
    abort.signal,
  );
  abort.abort();
  await expect(pending).rejects.toThrow('cancelled');
});
