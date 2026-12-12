import { MutationError } from './mutation';
import { compositionPolicy } from './composition';
/** Defense at platform boundaries: only portable leaf filenames, no directory traversal or collisions. */
export function validateOutputNames(
  names: readonly string[],
  extension: 'pdf' | 'zip' | 'png' | 'jpg' | 'webp' | 'json' = 'pdf',
): void {
  const seen = new Set<string>();
  if (!names.length || names.length > compositionPolicy.maxOutputs)
    throw new MutationError('invalid-operation');
  for (const name of names) {
    const folded = name.normalize('NFC').toLowerCase();
    if (
      !name ||
      new TextEncoder().encode(name).length > 200 ||
      name !== name.normalize('NFC') ||
      !folded.endsWith(`.${extension}`) ||
      /[<>:"/\\|?*\u202a-\u202e\u2066-\u2069]/u.test(name) ||
      Array.from(name).some(
        (char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127,
      ) ||
      /[. ]$/.test(name) ||
      /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name) ||
      seen.has(folded)
    )
      throw new MutationError('invalid-operation');
    seen.add(folded);
  }
}

/** PDF and explicit raster export only; homogeneous batches prevent format confusion. */
export function outputExtension(
  names: readonly string[],
): 'pdf' | 'png' | 'jpg' | 'webp' {
  const extension = names[0]?.split('.').at(-1)?.toLowerCase();
  if (
    extension !== 'pdf' &&
    extension !== 'png' &&
    extension !== 'jpg' &&
    extension !== 'webp'
  )
    throw new MutationError('invalid-operation');
  validateOutputNames(names, extension);
  return extension;
}
export function outputMime(name: string): string {
  if (name.toLowerCase().endsWith('.json')) {
    validateOutputNames([name], 'json');
    return 'application/json';
  }
  const ext = outputExtension([name]);
  return ext === 'pdf'
    ? 'application/pdf'
    : `image/${ext === 'jpg' ? 'jpeg' : ext}`;
}
