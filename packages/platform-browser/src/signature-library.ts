import {
  MutationError,
  validateDecorations,
  type SavedSignature,
  type SignatureLibrary,
} from '@pdf/pdf-core';

const database = 'pdfneko-local-signatures-v1';
const store = 'marks';
const maxCount = 24;
const maxBytes = 32 * 1024 * 1024;
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore(store, { keyPath: 'id' });
    request.onerror = () => reject(new MutationError('storage-full'));
    request.onblocked = () => reject(new MutationError('permission-denied'));
    request.onsuccess = () => resolve(request.result);
  });
}
async function transaction<T>(
  mode: IDBTransactionMode,
  operation: (
    items: IDBObjectStore,
    done: (value: T) => void,
    abort: () => void,
  ) => void,
): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(store, mode);
      let result: T;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(new MutationError('storage-full'));
      const abort = () => tx.abort();
      try {
        operation(
          tx.objectStore(store),
          (value) => {
            result = value;
          },
          abort,
        );
      } catch {
        abort();
      }
    });
  } finally {
    db.close();
  }
}
const bytes = ({ mark }: SavedSignature) =>
  mark.kind === 'image' ? mark.asset.blob.size : 0;
function valid(entry: SavedSignature): boolean {
  try {
    if (
      !entry.mark.signature ||
      !entry.name.trim() ||
      entry.name.length > 72 ||
      !/^[a-z0-9-]{1,72}$/i.test(entry.id)
    )
      return false;
    validateDecorations([entry.mark]);
    return true;
  } catch {
    return false;
  }
}

export const browserSignatureLibrary: SignatureLibrary = {
  list() {
    return transaction('readonly', (items, done) => {
      const request = items.getAll(undefined, maxCount);
      request.onsuccess = () =>
        done((request.result as SavedSignature[]).filter(valid));
    });
  },
  async save(entry) {
    const { mark } = entry;
    const normalized = { ...mark, pageIds: ['1'] } as const;
    const saved: SavedSignature = {
      ...entry,
      name: entry.name.trim(),
      mark:
        mark.kind === 'image'
          ? {
              ...mark,
              pageIds: ['1'],
              asset: {
                id: mark.asset.id,
                blob: mark.asset.blob,
                format: mark.asset.format,
                width: mark.asset.width,
                height: mark.asset.height,
                orientation: mark.asset.orientation,
              },
            }
          : normalized,
    };
    if (!valid(saved)) throw new MutationError('invalid-operation');
    await transaction<void>('readwrite', (items, done, abort) => {
      const request = items.getAll(undefined, maxCount + 1);
      request.onsuccess = () => {
        const others = (request.result as SavedSignature[]).filter(
          (item) => item.id !== saved.id,
        );
        if (
          others.length >= maxCount ||
          !others.every(valid) ||
          others.reduce((sum, item) => sum + bytes(item), bytes(saved)) >
            maxBytes
        ) {
          abort();
          return;
        }
        items.put(saved);
        done(undefined);
      };
    });
  },
  delete(id) {
    return transaction<void>('readwrite', (items, done) => {
      if (id) items.delete(id);
      else items.clear();
      done(undefined);
    });
  },
};
