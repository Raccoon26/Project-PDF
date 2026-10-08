/** Optional network services. No document, path, content, core or filesystem imports. */
export type AdPlacement = 'web-footer' | 'desktop-footer';
export interface AdProvider {
  initialize(signal: AbortSignal): Promise<void>;
  load(placement: AdPlacement, signal: AbortSignal): Promise<void>;
  refresh(signal: AbortSignal): Promise<void>;
  pause(): void;
  resume(): void;
  destroy(): void;
}
/** The only provider shipped in DEV-00. Makes no requests and creates no ad UI. */
export class NullAdProvider implements AdProvider {
  initialize(_signal: AbortSignal): Promise<void> {
    return Promise.resolve();
  }
  load(_placement: AdPlacement, _signal: AbortSignal): Promise<void> {
    return Promise.resolve();
  }
  refresh(_signal: AbortSignal): Promise<void> {
    return Promise.resolve();
  }
  pause(): void {
    /* No SDK installed. */
  }
  resume(): void {
    /* No SDK installed. */
  }
  destroy(): void {
    /* No resources owned. */
  }
}
export interface UpdateManifest {
  readonly version: string;
  readonly policy: 'optional' | 'mandatory';
  readonly releaseNotes: string;
}
export interface VerifiedUpdate {
  /** Implementation must be owned by the native signature-verifying adapter. */
  readonly version: string;
  installAndRestart(): Promise<void>;
}
export interface UpdateProvider {
  readonly channel: 'github-releases';
  check(signal: AbortSignal): Promise<UpdateManifest | null>;
  downloadAndVerify(
    update: UpdateManifest,
    signal: AbortSignal,
  ): Promise<VerifiedUpdate>;
}
export const updatePolicy = {
  channel: 'github-releases',
  requiredFromVersion: '1.0.0',
  allowOfflineStart: true,
  requireSignature: true,
} as const;
export type OptionalServiceResult<T> =
  | { readonly status: 'ok'; readonly value: T }
  | { readonly status: 'unavailable' };
/** Launch from the shell AFTER local UI is ready; never await this from a PDF job.
 * An abort-unaware SDK may continue internally: the future adapter must destroy it.
 */
export async function runOptionalService<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
): Promise<OptionalServiceResult<T>> {
  if (
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs <= 0 ||
    timeoutMs > 2_147_483_647
  )
    return { status: 'unavailable' };
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const unavailable = { status: 'unavailable' } as const;
  try {
    const timeout = new Promise<OptionalServiceResult<T>>((resolve) => {
      timer = setTimeout(() => {
        controller.abort();
        resolve(unavailable);
      }, timeoutMs);
    });
    const attempt = Promise.resolve()
      .then(() => operation(controller.signal))
      .then(
        (value): OptionalServiceResult<T> => ({ status: 'ok', value }),
        () => unavailable,
      );
    return await Promise.race([attempt, timeout]);
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}
