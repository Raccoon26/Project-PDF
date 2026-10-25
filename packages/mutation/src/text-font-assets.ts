import { MutationError } from '@pdf/pdf-core';
/** Fixed local bundled assets only. Neither URLs nor requests contain document/user text. */
export async function localFont(file: string): Promise<Uint8Array> {
  if (
    !/^(NotoSansCJKjp-(Regular|Bold)\.ttf|LiberationSerif-(Regular|Bold|Italic|BoldItalic)\.ttf)$/.test(
      file,
    )
  )
    throw new MutationError('invalid-operation');
  const response = await fetch(
    new URL(`/pdf-assets/editor-fonts/${file}`, self.location.href),
  );
  if (!response.ok) throw new MutationError('unsupported-feature');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.length || bytes.length > 24 * 1024 * 1024)
    throw new MutationError('memory-pressure');
  return bytes;
}
