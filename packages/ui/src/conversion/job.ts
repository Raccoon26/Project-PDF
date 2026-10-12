import { useCallback, useEffect, useRef, useState } from 'react';
import { performancePolicy, type JobContext } from '@pdf/core';
import { mutationErrorCode, type MutationErrorCode } from '@pdf/pdf-core';
export function devicePolicy(workloadBytes = 0) {
  const memory = (
    performance as Performance & {
      memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
    }
  ).memory;
  return performancePolicy({
    pressure: !!memory && memory.usedJSHeapSize > memory.jsHeapSizeLimit * 0.8,
    cores: navigator.hardwareConcurrency,
    ...('deviceMemory' in navigator
      ? { memoryGiB: Number(navigator.deviceMemory) }
      : {}),
    workloadBytes,
  });
}
export function useConversionJob() {
  const abort = useRef<AbortController | null>(null);
  const alive = useRef(true);
  const [busy, setBusy] = useState(false),
    [progress, setProgress] = useState(0),
    [error, setError] = useState<MutationErrorCode | null>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      abort.current?.abort();
    };
  }, []);
  const cancel = useCallback(() => abort.current?.abort(), []);
  const run = async (
    operation: (context: JobContext) => Promise<void>,
    workloadBytes = 0,
  ) => {
    if (abort.current) return false;
    const controller = new AbortController();
    abort.current = controller;
    let timedOut = false;
    const deadline = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 120_000);
    setBusy(true);
    setProgress(0);
    setError(null);
    try {
      await operation({
        signal: controller.signal,
        budget: devicePolicy(workloadBytes),
        onProgress: ({ completed, total }) => {
          if (alive.current) setProgress(total ? completed / total : 0);
        },
      });
      return !controller.signal.aborted;
    } catch (error) {
      if (alive.current && (!controller.signal.aborted || timedOut))
        setError(timedOut ? 'memory-pressure' : mutationErrorCode(error));
      return false;
    } finally {
      clearTimeout(deadline);
      abort.current = null;
      if (alive.current) setBusy(false);
    }
  };
  return { busy, progress, error, run, cancel, setError };
}
