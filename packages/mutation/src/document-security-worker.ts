import {
  DocumentSecurityError,
  MutationError,
  documentSecurityPolicy,
  pdfPassword,
  type PdfEncryption,
} from '@pdf/pdf-core';
import { PDFRawStream } from 'pdf-lib';
import { parseCompressionPdf } from './compression-parser';
import { name } from './compression-streams';
import type {
  SecurityRequest,
  SecurityResponse,
} from './document-security-protocol';
import {
  readMetadata,
  rewriteMetadata,
  verifyMetadata,
} from './security-metadata';
import {
  encryptOptions,
  openSecurityRuntime,
  readEncryption,
} from './security-qpdf';
import {
  checkSingleRevision,
  inspectProtection,
  requirePrivateMetadata,
  verifyPreservation,
} from './security-structure';

const decoder = new TextDecoder('utf-8', { fatal: true });
function passwordText(bytes?: Uint8Array) {
  if (!bytes) return '';
  if (bytes.byteLength > documentSecurityPolicy.maxPasswordBytes)
    throw new DocumentSecurityError('invalid-password');
  try {
    const value = decoder.decode(bytes);
    const encoded = pdfPassword(value);
    const consistent =
      encoded.length === bytes.length &&
      encoded.every((byte, index) => byte === bytes[index]);
    encoded.fill(0);
    if (!consistent) throw new DocumentSecurityError('invalid-password');
    return value;
  } catch {
    throw new DocumentSecurityError('invalid-password');
  }
}
const invalidOutput = () => new DocumentSecurityError('invalid-output');

function sameEncryption(a?: PdfEncryption, b?: PdfEncryption) {
  return (
    !!a &&
    !!b &&
    a.algorithm === b.algorithm &&
    a.revision === b.revision &&
    a.bits === b.bits &&
    a.permissionBits === b.permissionBits &&
    a.encryptMetadata === b.encryptMetadata
  );
}

async function execute(request: SecurityRequest): Promise<SecurityResponse> {
  const { source, change, memoryBytes } = request;
  const auth = passwordText(request.password);
  const engine = await openSecurityRuntime();
  const buffers = new Set<Uint8Array>();
  try {
    engine.input('/source.pdf', source);
    const encryption = readEncryption(engine, '/source.pdf', auth);
    if (encryption?.algorithm === 'mixed')
      throw new DocumentSecurityError('unsupported-feature');
    if (encryption && change && (!auth || encryption.authorization !== 'owner'))
      throw new DocumentSecurityError('owner-required');
    const plain = encryption
      ? engine.rewrite('/source.pdf', { password: auth, decrypt: '' })
      : source;
    if (plain !== source) buffers.add(plain);
    const pdf = await parseCompressionPdf(plain, false, memoryBytes);
    const signature = inspectProtection(pdf, source);
    if (!change) {
      return {
        kind: 'properties',
        result: {
          ...readMetadata(pdf),
          ...signature,
          pages: pdf.pages.length,
          version: pdf.version.slice(5),
          ...(encryption ? { encryption } : {}),
          forms: !!pdf.catalog.AcroForm(),
          tagged: pdf.catalog.has(name('StructTreeRoot')),
          layers: pdf.catalog.has(name('OCProperties')),
          attachments: pdf.context
            .enumerateIndirectObjects()
            .some(
              ([, value]) =>
                value instanceof PDFRawStream &&
                value.dict.get(name('Type')) === name('EmbeddedFile'),
            ),
        },
      };
    }
    if (signature.protection)
      throw new DocumentSecurityError('protected-document');
    if (encryption && !checkSingleRevision(source))
      throw new DocumentSecurityError('unsupported-feature');
    let result: Uint8Array<ArrayBuffer>;
    let outputAuth = auth;
    let userAuth = '';
    let expectedMetadata:
      Awaited<ReturnType<typeof rewriteMetadata>>['expected'] | undefined;
    if (change.kind === 'encrypt') {
      const user = passwordText(change.user);
      const owner = passwordText(change.owner);
      if (!owner || owner === user || (!user && !change.allowEmptyUser))
        throw new DocumentSecurityError('invalid-password');
      outputAuth = owner;
      userAuth = user;
      result = engine.rewrite('/source.pdf', {
        password: auth,
        encrypt: encryptOptions(
          user,
          owner,
          change.permissions,
          change.encryptMetadata,
        ),
      });
    } else if (change.kind === 'decrypt') {
      if (!encryption) throw new DocumentSecurityError('unsupported-feature');
      outputAuth = '';
      result = plain as Uint8Array<ArrayBuffer>;
    } else {
      const originalInfo = pdf.context.trailerInfo.Info;
      const originalXmp = pdf.catalog.get(name('Metadata'));
      const edited = await rewriteMetadata(pdf, change.metadata);
      buffers.add(edited.bytes);
      expectedMetadata = edited.expected;
      requirePrivateMetadata(pdf, originalInfo, pdf.context.trailerInfo.Info);
      requirePrivateMetadata(
        pdf,
        originalXmp,
        pdf.catalog.get(name('Metadata')),
      );
      engine.input('/edited.pdf', edited.bytes);
      result = engine.rewrite(
        '/edited.pdf',
        encryption
          ? { copyEncryption: '/source.pdf', encryptionFilePassword: auth }
          : {},
      );
    }
    buffers.add(result);
    engine.input('/edited.pdf', result);
    const verifiedEncryption = readEncryption(
      engine,
      '/edited.pdf',
      outputAuth,
    );
    if (change.kind === 'encrypt') {
      const userResult = readEncryption(engine, '/edited.pdf', userAuth);
      if (
        verifiedEncryption?.authorization !== 'owner' ||
        userResult?.authorization !== 'user' ||
        verifiedEncryption.revision !== 6 ||
        verifiedEncryption.algorithm !== 'aes256' ||
        verifiedEncryption.encryptMetadata !== change.encryptMetadata ||
        Object.keys(verifiedEncryption.permissions).some((key) => {
          const permission = key as keyof typeof verifiedEncryption.permissions;
          return (
            verifiedEncryption.permissions[permission] !==
            (permission === 'accessibility' || change.permissions[permission])
          );
        })
      )
        throw invalidOutput();
    }
    if (
      change.kind === 'metadata'
        ? encryption
          ? !sameEncryption(encryption, verifiedEncryption)
          : !!verifiedEncryption
        : change.kind === 'decrypt'
          ? !!verifiedEncryption
          : !verifiedEncryption
    )
      throw invalidOutput();
    const verificationBytes = verifiedEncryption
      ? engine.rewrite('/edited.pdf', { password: outputAuth, decrypt: '' })
      : result;
    buffers.add(verificationBytes);
    const verified = await parseCompressionPdf(
      verificationBytes,
      false,
      memoryBytes,
    );
    verifyPreservation(pdf, verified, change.kind === 'encrypt');
    if (expectedMetadata) verifyMetadata(verified, expectedMetadata);
    if (change.kind === 'metadata' && !checkSingleRevision(verificationBytes))
      throw invalidOutput();
    buffers.delete(result);
    return { kind: 'saved', result };
  } finally {
    for (const bytes of buffers) bytes.fill(0);
    engine.remove('/source.pdf');
    engine.remove('/edited.pdf');
  }
}

function respond(value: SecurityResponse) {
  self.postMessage(value, {
    transfer: value.kind === 'saved' ? [value.result.buffer] : [],
  });
}
self.onmessage = ({ data }: MessageEvent<SecurityRequest>) => {
  self.onmessage = null;
  const clear = () => {
    data.source.fill(0);
    data.password?.fill(0);
    if (data.change?.kind === 'encrypt') {
      data.change.user.fill(0);
      data.change.owner.fill(0);
    }
  };
  void execute(data).then(
    (value) => {
      clear();
      respond(value);
    },
    (error: unknown) => {
      clear();
      respond({
        kind: 'error',
        code:
          error instanceof DocumentSecurityError
            ? error.code
            : error instanceof MutationError && error.code === 'memory-pressure'
              ? 'memory-pressure'
              : 'invalid-pdf',
      });
    },
  );
};
