import { MutationError } from './mutation';
const MAX_PROFILE = 4 * 1024 * 1024;
/** Bounded RGB ICC container validation. Unsupported spaces never silently become DeviceRGB. */
export function validateRgbProfile(
  bytes: Uint8Array,
  requireSrgbPrimaries = false,
): void {
  const fail = (): never => {
    throw new MutationError('unsupported-feature');
  };
  if (bytes.length < 132 || bytes.length > MAX_PROFILE) fail();
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = (offset: number) =>
    String.fromCharCode(...bytes.subarray(offset, offset + 4));
  if (
    v.getUint32(0) !== bytes.length ||
    text(36) !== 'acsp' ||
    text(16) !== 'RGB ' ||
    text(20) !== 'XYZ '
  )
    fail();
  const count = v.getUint32(128);
  if (count > 256 || 132 + count * 12 > bytes.length) fail();
  const tags = new Map<string, { offset: number; size: number }>();
  for (let i = 0; i < count; i++) {
    const p = 132 + i * 12,
      offset = v.getUint32(p + 4),
      size = v.getUint32(p + 8);
    if (offset < 132 + count * 12 || size < 8 || offset + size > bytes.length)
      fail();
    tags.set(text(p), { offset, size });
  }
  if (requireSrgbPrimaries) {
    const primaries = {
      rXYZ: [0.4361, 0.2225, 0.0139],
      gXYZ: [0.3851, 0.7169, 0.0971],
      bXYZ: [0.1431, 0.0606, 0.7142],
    };
    for (const [name, expected] of Object.entries(primaries)) {
      const tag = tags.get(name);
      if (!tag || tag.size < 20 || text(tag.offset) !== 'XYZ ') fail();
      for (let i = 0; i < 3; i++)
        if (
          Math.abs(v.getInt32(tag!.offset + 8 + i * 4) / 65536 - expected[i]!) >
          0.005
        )
          fail();
    }
  }
}
/** ICC APP2 segments, in their declared order, stay inside the original JPEG and in PDF ICCBased. */
export function jpegColorProfile(bytes: Uint8Array): Uint8Array | undefined {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    segments = new Map<number, Uint8Array>();
  let count = 0,
    total = 0;
  for (let p = 2; p + 4 <= bytes.length;) {
    if (bytes[p++] !== 255) throw new MutationError('invalid-output');
    while (bytes[p] === 255) p++;
    const marker = bytes[p++]!;
    if (marker === 218 || marker === 217) break;
    const size = v.getUint16(p);
    if (size < 2 || p + size > bytes.length)
      throw new MutationError('invalid-output');
    if (
      marker === 226 &&
      String.fromCharCode(...bytes.subarray(p + 2, p + 14)) === 'ICC_PROFILE\0'
    ) {
      if (size < 16) throw new MutationError('invalid-output');
      const index = bytes[p + 14]!,
        declared = bytes[p + 15]!;
      if (
        !index ||
        !declared ||
        index > declared ||
        (count && count !== declared) ||
        segments.has(index)
      )
        throw new MutationError('invalid-output');
      count = declared;
      const part = bytes.subarray(p + 16, p + size);
      total += part.length;
      if (total > MAX_PROFILE) throw new MutationError('memory-pressure');
      segments.set(index, part);
    }
    p += size;
  }
  if (!count) return undefined;
  if (segments.size !== count) throw new MutationError('invalid-output');
  const profile = new Uint8Array(total);
  let position = 0;
  for (let i = 1; i <= count; i++) {
    const part = segments.get(i)!;
    profile.set(part, position);
    position += part.length;
  }
  validateRgbProfile(profile);
  return profile;
}
