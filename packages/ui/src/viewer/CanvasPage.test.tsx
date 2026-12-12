// @vitest-environment jsdom
import { StrictMode } from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ViewerController } from '@pdf/viewer';
import { messages } from '@pdf/i18n';
import { CanvasPage } from './CanvasPage';
afterEach(cleanup);
it('owns distinct canvases under StrictMode and releases every canceled render on unmount', async () => {
  const controller = new ViewerController(() => new Promise(() => {}), {
    platform: 'web',
  });
  const targets: HTMLCanvasElement[] = [];
  const cancels: ReturnType<typeof vi.fn>[] = [];
  vi.spyOn(controller, 'render').mockImplementation((_index, canvas) => {
    targets.push(canvas);
    canvas.width = 500;
    canvas.height = 700;
    let settle: () => void = () => {};
    const promise = new Promise<void>((resolve) => {
      settle = resolve;
    });
    const cancel = vi.fn(settle);
    cancels.push(cancel);
    return { promise, cancel };
  });
  for (let index = 0; index < 5; index++) {
    const view = render(
      <StrictMode>
        <CanvasPage
          controller={controller}
          index={index}
          scale={1}
          width={500}
          height={700}
          kind="page"
          priority={0}
          text={messages.en.viewer}
        />
      </StrictMode>,
    );
    view.unmount();
  }
  for (let i = 0; i < 10; i++) await Promise.resolve();
  expect(targets.length).toBe(10);
  expect(new Set(targets).size).toBe(10);
  for (const canvas of targets) {
    expect(canvas.width).toBe(0);
    expect(canvas.height).toBe(0);
  }
  for (const cancel of cancels) expect(cancel).toHaveBeenCalledOnce();
});

it('keeps a completed raster while the same page zooms and releases both on exit', async () => {
  const controller = new ViewerController(() => new Promise(() => {}), {
    platform: 'web',
  });
  const submitted: { target: HTMLCanvasElement; finish: () => void }[] = [];
  vi.spyOn(controller, 'render').mockImplementation((_index, target) => {
    target.width = 480;
    target.height = 640;
    let finish: () => void = () => {};
    const promise = new Promise<void>((resolve) => {
      finish = resolve;
    });
    submitted.push({ target, finish });
    return { promise, cancel: finish };
  });
  const output = (scale: number, revision: string) => (
    <CanvasPage
      controller={controller}
      index={1}
      scale={scale}
      width={480 * scale}
      height={640 * scale}
      kind="page"
      priority={0}
      text={messages.en.viewer}
      textRevision={revision}
      retainOnZoom
      zoomRevision={{ scale }}
    />
  );
  const view = render(output(1, 'unchanged'));
  await act(async () => submitted[0]!.finish());
  const first = submitted[0]!.target;
  view.rerender(output(2, 'unchanged'));
  expect(view.container.querySelector('canvas')).toBe(first);
  expect(first.style.width).toBe('960px');
  expect(first.width).toBe(480);
  await act(async () => submitted[1]!.finish());
  expect(view.container.querySelector('canvas')).toBe(submitted[1]!.target);
  expect(first.width).toBe(0);
  view.rerender(output(1, 'changed'));
  expect(view.container.querySelector('canvas')).toBe(submitted[2]!.target);
  expect(submitted[1]!.target.width).toBe(0);
  view.unmount();
  await act(async () => {});
  expect(submitted.map(({ target }) => target.width)).toEqual([0, 0, 0]);
});
