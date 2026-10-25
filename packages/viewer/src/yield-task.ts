import { PdfError, throwIfCancelled } from '@pdf/pdf-core';

/** A cancellable task boundary without nested setTimeout's platform-dependent clamp. */
export function yieldTask(signal: AbortSignal): Promise<void> {
  throwIfCancelled(signal);
  return new Promise<void>((resolve, reject) => {
    const channel = new MessageChannel();
    const close = () => {
      signal.removeEventListener('abort', abort);
      channel.port1.onmessage = null;
      channel.port1.close();
      channel.port2.close();
    };
    const abort = () => {
      close();
      reject(new PdfError('cancelled'));
    };
    channel.port1.onmessage = () => {
      close();
      resolve();
    };
    signal.addEventListener('abort', abort, { once: true });
    channel.port2.postMessage(null);
  });
}
