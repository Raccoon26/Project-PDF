import { MutationError } from './mutation';
import { compositionPolicy } from './composition';
/** Defense at platform boundaries: only portable leaf filenames, no directory traversal or collisions. */
export function validateOutputNames(
  names: readonly string[],
  extension: 'pdf' | 'zip' = 'pdf',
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
