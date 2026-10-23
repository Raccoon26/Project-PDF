import { expect, it } from 'vitest';
import { DocumentJobs } from './document-jobs';

it('cancels old-session operations, waits for cleanup, and rejects work after close', async () => {
  const jobs = new DocumentJobs();
  const external = new AbortController();
  const context = jobs.context({
    signal: external.signal,
    budget: { maxMemoryBytes: 1024, maxConcurrency: 1, maxQueuedJobs: 2 },
  });
  let finishCleanup!: () => void;
  jobs.track(
    new Promise<void>((resolve) => {
      finishCleanup = resolve;
    }),
  );
  let stopped = false;
  const stop = jobs.stop().then(() => {
    stopped = true;
  });
  expect(context.signal.aborted).toBe(true);
  expect(external.signal.aborted).toBe(false);
  expect(() => jobs.context(context)).toThrow('cancelled');
  await Promise.resolve();
  expect(stopped).toBe(false);
  finishCleanup();
  await stop;
  await jobs.stop();
});

it('keeps failures observable to the operation owner while allowing teardown', async () => {
  const jobs = new DocumentJobs();
  const error = new Error('parser failure');
  const operation = jobs.track(Promise.reject(error));
  await expect(operation).rejects.toBe(error);
  await jobs.stop();
});

it('bounds outstanding acknowledgements even after caller cancellation and releases settled slots', async () => {
  const jobs = new DocumentJobs();
  const abort = new AbortController();
  const job = {
    signal: abort.signal,
    budget: { maxMemoryBytes: 1024, maxConcurrency: 2, maxQueuedJobs: 32 },
  };
  const release: (() => void)[] = [];
  const operations = Array.from({ length: 64 }, () => {
    jobs.context(job);
    return jobs.track(new Promise<void>((resolve) => release.push(resolve)));
  });
  abort.abort();
  expect(() => jobs.context(job)).toThrow('resource-limit');
  for (const finish of release) finish();
  await Promise.all(operations);
  expect(() =>
    jobs.context({ ...job, signal: new AbortController().signal }),
  ).not.toThrow();
  await jobs.stop();
});
