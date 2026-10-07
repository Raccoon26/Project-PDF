// @vitest-environment jsdom
import { StrictMode } from 'react';
import { render, cleanup } from '@testing-library/react';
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
