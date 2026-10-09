import { mutationErrorCode } from '@pdf/pdf-core';
import { ZipArchive } from './zip';
export type ZipInput =
  | { kind: 'start'; names: readonly string[] }
  | { kind: 'append'; name: string; bytes: Uint8Array<ArrayBuffer> }
  | { kind: 'finish' };
export type ZipOutput =
  | { kind: 'ready' }
  | { kind: 'result'; blob: Blob }
  | { kind: 'error'; code: ReturnType<typeof mutationErrorCode> };
let archive: ZipArchive | undefined;
onmessage = (event: MessageEvent<ZipInput>) => {
  try {
    const message = event.data;
    if (message.kind === 'start') archive = new ZipArchive(message.names);
    else if (!archive) throw new Error();
    else if (message.kind === 'append')
      archive.append(message.name, message.bytes);
    else {
      postMessage({
        kind: 'result',
        blob: archive.finish(),
      } satisfies ZipOutput);
      archive = undefined;
      return;
    }
    postMessage({ kind: 'ready' } satisfies ZipOutput);
  } catch (error) {
    archive = undefined;
    postMessage({
      kind: 'error',
      code: mutationErrorCode(error),
    } satisfies ZipOutput);
  }
};
