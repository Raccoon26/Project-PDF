import { expect, it, vi } from 'vitest';
import { assertJobActive } from '@pdf/core';
import { runOptionalService } from '@pdf/network';
import { testJobContext } from '@pdf/testing';
it('local scheduling checks remain usable while optional services fail offline', async () => {
  const network = vi
    .spyOn(globalThis, 'fetch')
    .mockRejectedValue(new Error('offline'));
  const optional = runOptionalService(
    () => Promise.reject(new Error('provider unavailable')),
    20,
  );
  expect(() => assertJobActive(testJobContext())).not.toThrow();
  expect(await optional).toEqual({ status: 'unavailable' });
  expect(() => assertJobActive(testJobContext())).not.toThrow();
  expect(network).not.toHaveBeenCalled();
});
