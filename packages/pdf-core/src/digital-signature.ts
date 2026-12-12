export type SignatureIntegrity =
  'verified' | 'failed' | 'malformed' | 'unsupported' | 'unchecked';

export interface DigitalSignature {
  readonly integrity: SignatureIntegrity;
  readonly format?: string;
  readonly signedBytes?: number;
  readonly laterBytes?: number;
  readonly certification?: 1 | 2 | 3;
  readonly fieldLocked: boolean;
  readonly certificate?: {
    readonly commonName?: string;
    readonly notBefore: number;
    readonly notAfter: number;
  };
  readonly claimedTime?: number;
  readonly timestamp: 'not-checked';
  readonly trust: 'not-checked';
}

export interface DigitalSignatureReport {
  readonly status: 'none' | 'empty' | 'signed' | 'certified' | 'unknown';
  readonly emptyFields: number;
  readonly signatures: readonly DigitalSignature[];
}
