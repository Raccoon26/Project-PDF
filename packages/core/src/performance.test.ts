import { expect, it } from 'vitest';
import { performancePolicy, ResourceCache } from './performance';
it('uses conservative defaults and reduces concurrency/cache under pressure', () => {
  const fallback = performancePolicy(),
    capable = performancePolicy({ memoryGiB: 16, cores: 16 }),
    pressure = performancePolicy({ memoryGiB: 16, cores: 16, pressure: true });
  expect(fallback.maxConcurrency).toBe(1);
  expect(capable.maxConcurrency).toBe(3);
  expect(pressure).toEqual(fallback);
  expect(performancePolicy({ memoryGiB: NaN, cores: Infinity })).toEqual(
    fallback,
  );
});
it('releases LRU entries, replacements, oversized values and all residual resources exactly once', () => {
  const released: number[] = [],
    cache = new ResourceCache<number>(10, (value) => released.push(value));
  cache.set('a', 1, 4);
  cache.set('b', 2, 4);
  cache.get('a');
  cache.set('c', 3, 4);
  expect(released).toEqual([2]);
  expect(cache.get('b')).toBeUndefined();
  cache.set('a', 4, 2);
  expect(released).toEqual([2, 1]);
  expect(cache.set('huge', 5, 20)).toBe(false);
  cache.resize(0);
  cache.clear();
  expect(released.sort()).toEqual([1, 2, 3, 4, 5]);
  expect(cache.sizeBytes).toBe(0);
});
