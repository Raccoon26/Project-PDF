import {
  fromBER,
  GeneralizedTime,
  ObjectIdentifier,
  OctetString,
  UTCTime,
} from 'asn1js';
import {
  ContentInfo,
  SignedData,
  SignedDataVerifyError,
  type Certificate,
} from 'pkijs';
import type { DigitalSignature } from '@pdf/pdf-core';
import { maxCmsBytes } from './signature-structure';

const hashes = new Map([
  ['2.16.840.1.101.3.4.2.1', 'SHA-256'],
  ['2.16.840.1.101.3.4.2.2', 'SHA-384'],
  ['2.16.840.1.101.3.4.2.3', 'SHA-512'],
]);
const rsa = '1.2.840.113549.1.1.1';
const algorithms = new Map([
  ['1.2.840.113549.1.1.11', 'SHA-256'],
  ['1.2.840.113549.1.1.12', 'SHA-384'],
  ['1.2.840.113549.1.1.13', 'SHA-512'],
  ['1.2.840.10045.4.3.2', 'SHA-256'],
  ['1.2.840.10045.4.3.3', 'SHA-384'],
  ['1.2.840.10045.4.3.4', 'SHA-512'],
]);

type CmsResult = Pick<
  DigitalSignature,
  'integrity' | 'certificate' | 'claimedTime'
>;
function certificateDetails(
  certificate: Certificate | null | undefined,
): DigitalSignature['certificate'] {
  if (!certificate) return;
  const commonName = certificate.subject.typesAndValues
    .find(({ type }) => type === '2.5.4.3')
    ?.value.valueBlock.value.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, '')
    .slice(0, 160);
  return {
    ...(commonName ? { commonName } : {}),
    notBefore: certificate.notBefore.value.getTime(),
    notAfter: certificate.notAfter.value.getTime(),
  };
}

export async function verifyDetachedCms(
  cms: Uint8Array<ArrayBuffer>,
  document: () => ArrayBuffer,
): Promise<CmsResult> {
  try {
    if (!cms.length || cms.length > maxCmsBytes)
      return { integrity: 'malformed' };
    const parsed = fromBER(cms, {
      maxDepth: 32,
      maxNodes: 4000,
      maxContentLength: maxCmsBytes,
      parseEmbedded: false,
    });
    if (
      parsed.offset < 0 ||
      cms.subarray(parsed.offset).some((value) => value !== 0)
    )
      return { integrity: 'malformed' };
    const envelope = new ContentInfo({ schema: parsed.result });
    if (envelope.contentType !== ContentInfo.SIGNED_DATA)
      return { integrity: 'unsupported' };
    const signed = new SignedData({ schema: envelope.content });
    if (
      signed.encapContentInfo.eContent ||
      signed.encapContentInfo.eContentType !== ContentInfo.DATA ||
      signed.signerInfos.length !== 1 ||
      (signed.certificates?.length ?? 0) > 16
    )
      return { integrity: 'unsupported' };
    const signer = signed.signerInfos[0]!;
    const hash = hashes.get(signer.digestAlgorithm.algorithmId);
    const algorithm = signer.signatureAlgorithm.algorithmId;
    if (!hash || (algorithm !== rsa && algorithms.get(algorithm) !== hash))
      return { integrity: 'unsupported' };

    const attrs = signer.signedAttrs?.attributes;
    if (attrs) {
      const digest = attrs.filter(
        ({ type }) => type === '1.2.840.113549.1.9.4',
      );
      const types = attrs.filter(({ type }) => type === '1.2.840.113549.1.9.3');
      const kind = types[0]?.values[0];
      if (
        types.length !== 1 ||
        types[0]?.values.length !== 1 ||
        !(kind instanceof ObjectIdentifier) ||
        kind.valueBlock.toString() !== ContentInfo.DATA ||
        digest.length !== 1 ||
        digest[0]?.values.length !== 1 ||
        !(digest[0]?.values[0] instanceof OctetString)
      )
        return { integrity: 'malformed' };
    }
    const verification = await signed.verify({
      signer: 0,
      data: document(),
      checkChain: false,
      extendedMode: true,
    });
    const certificate = certificateDetails(verification.signerCertificate);
    const time = attrs?.find(({ type }) => type === '1.2.840.113549.1.9.5')
      ?.values[0];
    const claimedTime =
      time instanceof UTCTime || time instanceof GeneralizedTime
        ? time.toDate().getTime()
        : NaN;
    return {
      integrity: verification.signatureVerified ? 'verified' : 'failed',
      ...(certificate ? { certificate } : {}),
      ...(verification.signatureVerified && Number.isFinite(claimedTime)
        ? { claimedTime }
        : {}),
    };
  } catch (error) {
    if (error instanceof SignedDataVerifyError) {
      const certificate = certificateDetails(error.signerCertificate);
      const integrity =
        error.code === 15 &&
        error.message ===
          "Error during verification: Message digest doesn't match"
          ? 'failed'
          : error.code === 7
            ? 'unsupported'
            : 'unchecked';
      return { integrity, ...(certificate ? { certificate } : {}) };
    }
    return { integrity: 'malformed' };
  }
}
