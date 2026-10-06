import { afterEach, describe, expect, it, vi } from 'vitest';
import { NullAdProvider, runOptionalService, updatePolicy } from './index';
afterEach(() => vi.useRealTimers());
describe('optional services', () => {
  it.each([0, -1, 0.5, Infinity, 2_147_483_648])(
    'rejects an invalid timeout %s without starting the service',
    async (timeout) => {
      const operation = vi.fn(() => Promise.resolve());
      expect(await runOptionalService(operation, timeout)).toEqual({
        status: 'unavailable',
      });
      expect(operation).not.toHaveBeenCalled();
    },
  );
  it('ships a no-network null provider', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const provider = new NullAdProvider();
    const signal = new AbortController().signal;
    await provider.initialize(signal);
    await provider.load('desktop-footer', signal);
    await provider.refresh(signal);
    provider.pause();
    provider.resume();
    provider.destroy();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it('contains synchronous and asynchronous failures', async () => {
    expect(
      await runOptionalService(() => {
        throw new Error('offline');
      }, 10),
    ).toEqual({ status: 'unavailable' });
    expect(
      await runOptionalService(() => Promise.reject(new Error('ad SDK')), 10),
    ).toEqual({ status: 'unavailable' });
  });
  it('aborts and bounds a hung service', async () => {
    vi.useFakeTimers();
    let serviceSignal: AbortSignal | undefined;
    const result = runOptionalService((signal) => {
      serviceSignal = signal;
      return new Promise(() => {});
    }, 50);
    await vi.advanceTimersByTimeAsync(50);
    expect(await result).toEqual({ status: 'unavailable' });
    expect(serviceSignal?.aborted).toBe(true);
  });
  it('returns successful checks and keeps offline signed-update policy', async () => {
    expect(
      await runOptionalService(() => Promise.resolve('available'), 50),
    ).toEqual({ status: 'ok', value: 'available' });
    expect(updatePolicy).toMatchObject({
      channel: 'github-releases',
      requireSignature: true,
      allowOfflineStart: true,
      requiredFromVersion: '1.0.0',
    });
  });
});
