import type {
  DocumentProperties,
  DocumentSecurityChange,
  DocumentSecurityErrorCode,
} from '@pdf/pdf-core';

export interface SecurityRequest {
  readonly source: Uint8Array<ArrayBuffer>;
  readonly password?: Uint8Array<ArrayBuffer> | undefined;
  readonly change?: DocumentSecurityChange | undefined;
  readonly memoryBytes: number;
}
export type SecurityResponse =
  | { kind: 'error'; code: DocumentSecurityErrorCode }
  | { kind: 'properties'; result: DocumentProperties }
  | { kind: 'saved'; result: Uint8Array<ArrayBuffer> };
