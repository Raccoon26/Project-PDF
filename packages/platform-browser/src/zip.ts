import {
  MutationError,
  compositionPolicy,
  validateOutputNames,
} from '@pdf/pdf-core';
const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++)
    value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  return value >>> 0;
});
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255]!;
  return (crc ^ 0xffffffff) >>> 0;
}
function header(size: number): {
  bytes: Uint8Array<ArrayBuffer>;
  view: DataView;
} {
  const bytes = new Uint8Array(size);
  return { bytes, view: new DataView(bytes.buffer) };
}
/** ZIP store method: PDF streams are already compressed. Runs in its own disposable local Worker. */
export class ZipArchive {
  private readonly files: Blob[] = [];
  private readonly directory: Uint8Array<ArrayBuffer>[] = [];
  private offset = 0;
  private payloadBytes = 0;
  constructor(private readonly names: readonly string[]) {
    validateOutputNames(names);
  }
  append(name: string, bytes: Uint8Array<ArrayBuffer>): void {
    if (
      name !== this.names[this.files.length] ||
      !bytes.length ||
      this.payloadBytes + bytes.length >
        compositionPolicy.maxAggregateOutputBytes
    )
      throw new MutationError('invalid-output');
    const filename = new TextEncoder().encode(name),
      crc = crc32(bytes);
    const local = header(30 + filename.length),
      central = header(46 + filename.length);
    local.view.setUint32(0, 0x04034b50, true);
    local.view.setUint16(4, 20, true);
    local.view.setUint16(6, 0x800, true);
    local.view.setUint16(12, 33, true); // 1980-01-01, deterministic and not document metadata.
    local.view.setUint32(14, crc, true);
    local.view.setUint32(18, bytes.length, true);
    local.view.setUint32(22, bytes.length, true);
    local.view.setUint16(26, filename.length, true);
    local.bytes.set(filename, 30);
    central.view.setUint32(0, 0x02014b50, true);
    central.view.setUint16(4, 20, true);
    central.view.setUint16(6, 20, true);
    central.view.setUint16(8, 0x800, true);
    central.view.setUint16(14, 33, true);
    central.view.setUint32(16, crc, true);
    central.view.setUint32(20, bytes.length, true);
    central.view.setUint32(24, bytes.length, true);
    central.view.setUint16(28, filename.length, true);
    central.view.setUint32(42, this.offset, true);
    central.bytes.set(filename, 46);
    this.files.push(new Blob([local.bytes, bytes]));
    this.directory.push(central.bytes);
    this.offset += local.bytes.length + bytes.length;
    this.payloadBytes += bytes.length;
  }
  finish(): Blob {
    if (this.files.length !== this.names.length)
      throw new MutationError('invalid-output');
    const end = header(22),
      directorySize = this.directory.reduce(
        (sum, bytes) => sum + bytes.length,
        0,
      );
    end.view.setUint32(0, 0x06054b50, true);
    end.view.setUint16(8, this.files.length, true);
    end.view.setUint16(10, this.files.length, true);
    end.view.setUint32(12, directorySize, true);
    end.view.setUint32(16, this.offset, true);
    return new Blob([...this.files, ...this.directory, end.bytes], {
      type: 'application/zip',
    });
  }
}
