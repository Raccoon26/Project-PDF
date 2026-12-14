import {
  PDFDict,
  PDFHexString,
  PDFRawStream,
  PDFString,
  PDFWriter,
  type PDFObject,
} from 'pdf-lib';
import {
  DocumentSecurityError,
  documentSecurityPolicy,
  metadataFields,
  type DocumentMetadata,
  type MetadataChange,
  type MetadataField,
} from '@pdf/pdf-core';
import type { CompressionPdf } from './compression-parser';
import { name, readPlainStream } from './compression-streams';
import { parseXmp, updateXmp, xmpMetadata } from './security-xmp';

const keys: Record<MetadataField, string> = {
  title: 'Title',
  author: 'Author',
  subject: 'Subject',
  keywords: 'Keywords',
  creator: 'Creator',
  producer: 'Producer',
  created: 'CreationDate',
  modified: 'ModDate',
  language: 'Lang',
};
const known = new Set(Object.values(keys));
// Technical flags in the Info dictionary are not custom descriptive metadata.
known.add('Trapped');
const invalid = () => new DocumentSecurityError('invalid-metadata');

function asText(object: PDFObject | undefined) {
  return object instanceof PDFString || object instanceof PDFHexString
    ? object.decodeText().slice(0, 8192)
    : undefined;
}

export function readMetadata(pdf: CompressionPdf) {
  const info: DocumentMetadata = {};
  let xmp: DocumentMetadata = {};
  const customInfoKeys: string[] = [];
  const infoRef = pdf.context.trailerInfo.Info;
  const infoDict = pdf.context.lookup(infoRef);
  const normalizedInfo = infoDict instanceof PDFDict ? infoDict : undefined;
  let metadataReadable = !infoRef || !!normalizedInfo;
  for (const field of metadataFields) {
    const object = (
      field === 'language' ? pdf.catalog : normalizedInfo
    )?.lookup(name(keys[field]));
    const value = asText(object);
    if (value !== undefined) info[field] = value;
  }
  if (normalizedInfo) {
    for (const key of normalizedInfo.keys()) {
      const decoded = key.decodeText();
      if (!known.has(decoded) && customInfoKeys.length < 256)
        customInfoKeys.push(decoded.slice(0, 256));
    }
  }
  const hasXmp = pdf.catalog.has(name('Metadata'));
  if (hasXmp) {
    const stream = pdf.catalog.lookup(name('Metadata'));
    try {
      const bytes =
        stream instanceof PDFRawStream
          ? readPlainStream(stream, documentSecurityPolicy.maxXmpBytes)
          : undefined;
      if (!bytes) throw invalid();
      xmp = xmpMetadata(parseXmp(bytes));
      for (const field of metadataFields) {
        const text = xmp[field];
        if (text !== undefined) xmp[field] = text.slice(0, 8192);
      }
    } catch {
      metadataReadable = false;
    }
  }
  return {
    info,
    xmp,
    metadata: { ...xmp, ...info },
    hasXmp,
    customInfoKeys,
    metadataReadable,
  };
}

function dateValue(value: string) {
  // Preserve timezone and precision instead of interpreting a local wall-clock date.
  const iso =
    /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}):(\d{2})(Z|[+-]\d{2}:\d{2})?)?$/u.exec(
      value,
    );
  const pdf =
    /^D:(\d{4})(\d{2})(\d{2})(?:(\d{2})(\d{2})(\d{2})(Z|[+-]\d{2}'\d{2}'?)?)?$/u.exec(
      value,
    );
  const date = iso ?? pdf;
  if (!date) throw invalid();
  const [, year, month, day, hour, minute, second, zone] = date;
  const calendar = `${year}-${month}-${day}`;
  const full = `${calendar}T${hour ?? '00'}:${minute ?? '00'}:${second ?? '00'}Z`;
  const dateTime = new Date(full);
  if (
    !Number.isFinite(dateTime.getTime()) ||
    dateTime.toISOString().slice(0, 19) !== full.slice(0, 19)
  )
    throw invalid();
  const digits = zone?.slice(1).replace(/[':]/gu, '');
  if (
    zone &&
    zone !== 'Z' &&
    (!digits || +digits.slice(0, 2) > 23 || +digits.slice(2) > 59)
  )
    throw invalid();
  const isoZone = digits
    ? `${zone![0]}${digits.slice(0, 2)}:${digits.slice(2)}`
    : (zone ?? '');
  const pdfZone = digits
    ? `${zone![0]}${digits.slice(0, 2)}'${digits.slice(2)}'`
    : (zone ?? '');
  return {
    info: `D:${year}${month}${day}${hour ?? ''}${minute ?? ''}${second ?? ''}${pdfZone}`,
    xmp: hour ? `${calendar}T${hour}:${minute}:${second}${isoZone}` : calendar,
  };
}

function normalized(value: string, field: MetadataField) {
  if (
    Array.from(value).length > 4096 ||
    // eslint-disable-next-line no-control-regex -- the whitespace code points are allowed by XML.
    /[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/u.test(
      value,
    )
  )
    throw invalid();
  if (field === 'created' || field === 'modified') return dateValue(value);
  if (
    field === 'language' &&
    !/^[a-z]{1,8}(?:-[a-z0-9]{1,8}){0,15}$/iu.test(value)
  )
    throw invalid();
  return { info: value, xmp: value };
}

type Expected = {
  readonly clear: boolean;
  readonly info: Changes;
  readonly xmp: Changes;
  readonly removeCustomInfo: boolean;
};
type Changes = Partial<Record<MetadataField, string | null>>;

export async function rewriteMetadata(
  pdf: CompressionPdf,
  change: MetadataChange,
) {
  const clear = change.kind === 'clear-document-metadata';
  const expected: Expected = {
    clear,
    info: {},
    xmp: {},
    removeCustomInfo: clear || !!change.removeCustomInfo,
  };
  const previousInfo = pdf.context.trailerInfo.Info;
  if (clear) {
    delete pdf.context.trailerInfo.Info;
    pdf.catalog.delete(name('Metadata'));
    pdf.catalog.delete(name('Lang'));
  } else {
    const existing = pdf.context.lookup(previousInfo);
    if (previousInfo && !(existing instanceof PDFDict)) throw invalid();
    const info =
      existing instanceof PDFDict ? existing.clone() : pdf.context.obj({});
    let updateInfo = false;
    for (const field of metadataFields) {
      const raw = change.values[field];
      if (raw === undefined) continue;
      if (raw !== null && (!raw || typeof raw !== 'string')) throw invalid();
      const value = raw === null ? undefined : normalized(raw, field);
      const valueKey = name(keys[field]);
      const dict = field === 'language' ? pdf.catalog : info;
      if (value) dict.set(valueKey, PDFHexString.fromText(value.info));
      else dict.delete(valueKey);
      if (dict === info) updateInfo = true;
      expected.info[field] = value?.info ?? null;
      expected.xmp[field] = value?.xmp ?? null;
    }
    if (change.removeCustomInfo) {
      for (const key of info.keys())
        if (!known.has(key.decodeText())) info.delete(key);
      updateInfo = true;
    }
    if (updateInfo) {
      if (info.keys().length)
        pdf.context.trailerInfo.Info = pdf.context.register(info);
      else delete pdf.context.trailerInfo.Info;
    }
    if (Object.keys(expected.xmp).length) {
      const raw = pdf.catalog.lookup(name('Metadata'));
      const packet =
        raw instanceof PDFRawStream
          ? readPlainStream(raw, documentSecurityPolicy.maxXmpBytes)
          : undefined;
      if (raw && !packet) throw invalid();
      if (
        packet ||
        Object.values(expected.xmp).some((value) => value !== null)
      ) {
        const output = updateXmp(packet && parseXmp(packet), expected.xmp);
        const stream = pdf.context.stream(output, {
          Type: 'Metadata',
          Subtype: 'XML',
        });
        pdf.catalog.set(name('Metadata'), pdf.context.register(stream));
      }
    }
  }
  // The security runtime prunes superseded, unreachable objects before Save As.
  const bytes = await PDFWriter.forContext(
    pdf.context,
    512,
  ).serializeToBuffer();
  bytes[7] = pdf.version.charCodeAt(7);
  return { bytes, expected };
}

export function verifyMetadata(pdf: CompressionPdf, expected: Expected) {
  const report = readMetadata(pdf);
  if (
    (expected.clear &&
      (pdf.context.trailerInfo.Info ||
        report.hasXmp ||
        pdf.catalog.has(name('Lang')))) ||
    (expected.removeCustomInfo && report.customInfoKeys.length)
  )
    throw new DocumentSecurityError('invalid-output');
  for (const location of ['info', 'xmp'] as const) {
    for (const field of metadataFields) {
      const value = expected[location][field];
      if (
        value !== undefined &&
        report[location][field] !== (value ?? undefined)
      )
        throw new DocumentSecurityError('invalid-output');
    }
  }
}
