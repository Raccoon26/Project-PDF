import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { validateOutputNames } from '@pdf/pdf-core';
import { ZipArchive } from '../../packages/platform-browser/src/zip';
describe('local ZIP output', () => {
  it('round-trips Unicode names and exact bytes through an independent ZIP/CRC implementation', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'pdfneko-zip-'));
    try {
      const zip = new ZipArchive(['보고서-001.pdf', '報告-002.pdf']);
      zip.append('보고서-001.pdf', new Uint8Array([0, 1, 2, 255]));
      zip.append('報告-002.pdf', new TextEncoder().encode('%PDF-synthetic'));
      await writeFile(
        join(directory, 'parts.zip'),
        new Uint8Array(await zip.finish().arrayBuffer()),
      );
      const result = execFileSync(
        'python3',
        [
          '-c',
          'import sys,zipfile,json; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(json.dumps([(n,list(z.read(n))) for n in z.namelist()]))',
          join(directory, 'parts.zip'),
        ],
        { encoding: 'utf8' },
      );
      expect(JSON.parse(result)).toEqual([
        ['보고서-001.pdf', [0, 1, 2, 255]],
        ['報告-002.pdf', [...new TextEncoder().encode('%PDF-synthetic')]],
      ]);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
  it('does not finish incomplete or out-of-order output sets', () => {
    const archive = new ZipArchive(['one.pdf', 'two.pdf']);
    expect(() => archive.append('two.pdf', new Uint8Array([1]))).toThrow(
      'invalid-output',
    );
    archive.append('one.pdf', new Uint8Array([1]));
    expect(() => archive.finish()).toThrow('invalid-output');
  });
  it.each([
    '../x.pdf',
    'x/y.pdf',
    'x\\y.pdf',
    'CON.pdf',
    'x:foo.pdf',
    'x\u0000.pdf',
    'x.pdf ',
    'a\u202e.pdf',
  ])('refuses unsafe output %s', (name) => {
    expect(() => validateOutputNames([name])).toThrow('invalid-operation');
  });
  it('refuses collisions and non-normalized names across case-insensitive filesystems', () => {
    expect(() => validateOutputNames(['One.pdf', 'one.pdf'])).toThrow(
      'invalid-operation',
    );
    expect(() => validateOutputNames(['e\u0301.pdf'])).toThrow(
      'invalid-operation',
    );
    expect(() => validateOutputNames(['parts.zip'], 'zip')).not.toThrow();
  });
});
