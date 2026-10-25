import { afterEach, expect, it, vi } from 'vitest';
import { yieldTask } from './yield-task';

afterEach(() => vi.unstubAllGlobals());

function observePorts() {
  const Original = MessageChannel;
  const channels: MessageChannel[] = [];
  vi.stubGlobal(
    'MessageChannel',
    class extends Original {
      constructor() {
        super();
        vi.spyOn(this.port1, 'close');
        vi.spyOn(this.port2, 'close');
        channels.push(this);
      }
    },
  );
  return channels;
}

it('yields beyond microtasks and releases both ports after delivery', async () => {
  const channels = observePorts();
  let resumed = false;
  const pending = yieldTask(new AbortController().signal).then(() => {
    resumed = true;
  });
  await Promise.resolve();
  expect(resumed).toBe(false);
  await pending;
  expect(channels).toHaveLength(1);
  expect(channels[0]!.port1.close).toHaveBeenCalledOnce();
  expect(channels[0]!.port2.close).toHaveBeenCalledOnce();
});

it('aborts a queued yield immediately, closes ports and starts no channel for an aborted job', async () => {
  const channels = observePorts();
  const abort = new AbortController();
  const pending = yieldTask(abort.signal);
  abort.abort();
  await expect(pending).rejects.toMatchObject({ code: 'cancelled' });
  expect(channels[0]!.port1.close).toHaveBeenCalledOnce();
  expect(channels[0]!.port2.close).toHaveBeenCalledOnce();
  expect(() => yieldTask(abort.signal)).toThrow('cancelled');
  expect(channels).toHaveLength(1);
});
