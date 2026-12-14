import type { JobContext } from '@pdf/core';
import type { CapabilityReason } from './compatibility';
import type { PdfDocumentSource } from './viewer';

export const documentSecurityPolicy = Object.freeze({
  maxInputBytes: 32 * 1024 * 1024,
  maxOutputBytes: 40 * 1024 * 1024,
  maxXmpBytes: 1024 * 1024,
  maxPasswordBytes: 127,
  timeoutMs: 90_000,
});

export const metadataFields = [
  'title',
  'author',
  'subject',
  'keywords',
  'creator',
  'producer',
  'created',
  'modified',
  'language',
] as const;
export type MetadataField = (typeof metadataFields)[number];
export type DocumentMetadata = Partial<Record<MetadataField, string>>;

export interface PdfPermissions {
  readonly print: 'none' | 'low' | 'full';
  readonly extract: boolean;
  readonly annotate: boolean;
  readonly form: boolean;
  readonly assemble: boolean;
  readonly modifyOther: boolean;
  readonly accessibility: boolean;
}

export const standardPdfPermissions: PdfPermissions = Object.freeze({
  print: 'full',
  extract: true,
  annotate: true,
  form: true,
  assemble: true,
  modifyOther: true,
  accessibility: true,
});

export interface PdfEncryption {
  readonly authorization: 'user' | 'owner';
  readonly revision: number;
  readonly bits: number;
  readonly algorithm: 'rc4' | 'aes128' | 'aes256' | 'mixed';
  readonly permissions: PdfPermissions;
  readonly permissionBits: number;
  readonly encryptMetadata: boolean;
}

export interface DocumentProperties {
  readonly pages: number;
  readonly version: string;
  readonly metadata: DocumentMetadata;
  readonly info: DocumentMetadata;
  readonly xmp: DocumentMetadata;
  readonly customInfoKeys: readonly string[];
  readonly hasXmp: boolean;
  readonly signed: boolean;
  readonly signatureFields: boolean;
  readonly forms: boolean;
  readonly tagged: boolean;
  readonly layers: boolean;
  readonly attachments: boolean;
  readonly encryption?: PdfEncryption;
  readonly protection?: CapabilityReason | undefined;
  readonly metadataReadable: boolean;
}

export type MetadataChange =
  | {
      readonly kind: 'fields';
      readonly values: Readonly<Partial<Record<MetadataField, string | null>>>;
      readonly removeCustomInfo?: boolean;
    }
  | { readonly kind: 'clear-document-metadata' };

export type DocumentSecurityChange =
  | {
      readonly kind: 'encrypt';
      readonly user: Uint8Array<ArrayBuffer>;
      readonly owner: Uint8Array<ArrayBuffer>;
      readonly permissions: PdfPermissions;
      readonly encryptMetadata: boolean;
      readonly allowEmptyUser: boolean;
    }
  | { readonly kind: 'decrypt' }
  | { readonly kind: 'metadata'; readonly metadata: MetadataChange };

export type DocumentSecurityErrorCode =
  | 'password-required'
  | 'wrong-password'
  | 'owner-required'
  | 'invalid-password'
  | 'invalid-metadata'
  | 'invalid-pdf'
  | 'unsupported-feature'
  | 'protected-document'
  | 'memory-pressure'
  | 'invalid-output'
  | 'cancelled'
  | 'engine-unavailable';

export class DocumentSecurityError extends Error {
  constructor(readonly code: DocumentSecurityErrorCode) {
    super(code);
    this.name = 'DocumentSecurityError';
  }
}

export interface DocumentSecurityEngine {
  inspect(
    source: PdfDocumentSource,
    password: Uint8Array<ArrayBuffer> | undefined,
    context: JobContext,
  ): Promise<DocumentProperties>;
  save(
    source: PdfDocumentSource,
    password: Uint8Array<ArrayBuffer> | undefined,
    change: DocumentSecurityChange,
    context: JobContext,
  ): Promise<Uint8Array<ArrayBuffer>>;
}

/** Restrict input to well-formed, losslessly encodable UTF-8 PDF passwords. */
export function pdfPassword(value: string): Uint8Array<ArrayBuffer> {
  if (value.length > documentSecurityPolicy.maxPasswordBytes)
    throw new DocumentSecurityError('invalid-password');
  for (const character of value) {
    const point = character.codePointAt(0)!;
    if (point < 32 || point === 127 || (point >= 0xd800 && point <= 0xdfff))
      throw new DocumentSecurityError('invalid-password');
  }
  const bytes = new TextEncoder().encode(value);
  if (bytes.length > documentSecurityPolicy.maxPasswordBytes)
    throw new DocumentSecurityError('invalid-password');
  return bytes;
}
