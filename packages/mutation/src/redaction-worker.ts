import {
  DocumentSecurityError,
  MutationError,
  RedactionError,
} from '@pdf/pdf-core';
import {
  applyRedaction,
  inspectRedaction,
  searchRedaction,
} from './redaction-backend';
import type { RedactionRequest, RedactionResponse } from './redaction-protocol';

async function execute({
  operation,
  source,
  memoryBytes,
}: RedactionRequest): Promise<RedactionResponse> {
  let published = -Infinity;
  const progress = (completed: number, total: number) => {
    const now = performance.now();
    // Bound main-thread notifications between the initial and final phases.
    if (completed > 1 && completed < total - 2 && now - published < 50) return;
    published = now;
    self.postMessage({
      kind: 'progress',
      completed,
      total,
    } satisfies RedactionResponse);
  };
  switch (operation.kind) {
    case 'inspect':
      return {
        kind: 'inspect',
        result: await inspectRedaction(source, memoryBytes),
      };
    case 'search':
      return {
        kind: 'search',
        result: await searchRedaction(
          source,
          operation.query,
          memoryBytes,
          progress,
        ),
      };
    case 'apply':
      return {
        kind: 'apply',
        result: await applyRedaction(
          source,
          operation.plan,
          memoryBytes,
          progress,
        ),
      };
  }
}

self.onmessage = ({ data }: MessageEvent<RedactionRequest>) => {
  self.onmessage = null;
  void execute(data)
    .then(
      (event) => {
        self.postMessage(event, {
          transfer: event.kind === 'apply' ? [event.result.bytes.buffer] : [],
        });
      },
      (error: unknown) => {
        const code =
          error instanceof RedactionError
            ? error.code
            : error instanceof MutationError &&
                (error.code === 'encrypted' || error.code === 'invalid-pdf')
              ? error.code
              : (error instanceof MutationError ||
                    error instanceof DocumentSecurityError) &&
                  error.code === 'memory-pressure'
                ? 'resource-limit'
                : error instanceof DocumentSecurityError &&
                    error.code === 'engine-unavailable'
                  ? 'engine-unavailable'
                  : 'unsupported';
        self.postMessage({ kind: 'error', code } satisfies RedactionResponse);
      },
    )
    .finally(() => data.source.fill(0));
};
