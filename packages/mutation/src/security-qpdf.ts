import {
  DocumentSecurityError,
  documentSecurityPolicy,
  type PdfEncryption,
  type PdfPermissions,
} from '@pdf/pdf-core';

type Job = Record<string, unknown>;
type Slot = '/source.pdf' | '/edited.pdf' | '/result.pdf';
interface Stream {
  readonly path: string;
  readonly position: number;
}
interface CoreOptions {
  wasmBinary: ArrayBuffer;
  print(line: string): void;
  printErr(line: string): void;
}
interface Core {
  readonly FS: {
    writeFile(path: string, data: Uint8Array, options?: { canOwn: true }): void;
    readFile(path: string): Uint8Array;
    write(
      stream: Stream,
      buffer: Uint8Array,
      offset: number,
      length: number,
      position?: number,
      canOwn?: boolean,
    ): number;
    lookupPath(path: string): {
      node: { contents?: Uint8Array; usedBytes?: number };
    };
    unlink(path: string): void;
  };
  callMain(args: string[]): number;
}

const utf8 = new TextEncoder();
const resultPath = '/result.pdf';
const jobPath = '/job.json';
const maxLog = 16_384;

export async function openSecurityRuntime() {
  const base = new URL('/pdf-assets/security/', self.location.href);
  if (!globalThis.crypto?.getRandomValues)
    throw new DocumentSecurityError('engine-unavailable');
  let core: Core;
  let stdout = '';
  let stderr = '';
  let truncated = false;
  function append(previous: string, line: string) {
    if (previous.length + line.length + 1 > maxLog) {
      truncated = true;
      return previous;
    }
    return `${previous}${line}\n`;
  }
  try {
    const script = new URL('qpdf-core.mjs', base).href;
    const [module, response] = await Promise.all([
      import(/* @vite-ignore */ script) as Promise<{
        default(options: CoreOptions): Promise<Core>;
      }>,
      fetch(new URL('qpdf-core.wasm', base), { mode: 'same-origin' }),
    ]);
    if (!response.ok) throw new DocumentSecurityError('engine-unavailable');
    core = await module.default({
      wasmBinary: await response.arrayBuffer(),
      print: (line) => (stdout = append(stdout, line)),
      printErr: (line) => (stderr = append(stderr, line)),
    });
    const write = core.FS.write.bind(core.FS);
    core.FS.write = (stream, buffer, offset, length, position, canOwn) => {
      if (
        stream.path === resultPath &&
        (position ?? stream.position) + length >
          documentSecurityPolicy.maxOutputBytes
      )
        throw new DocumentSecurityError('memory-pressure');
      return write(stream, buffer, offset, length, position, canOwn);
    };
  } catch {
    throw new DocumentSecurityError('engine-unavailable');
  }
  function unlink(path: string) {
    try {
      core.FS.lookupPath(path).node.contents?.fill(0);
      core.FS.unlink(path);
    } catch {
      // A rejected job may not have created its output.
    }
  }
  function run(job: Job, password?: string) {
    const bytes = utf8.encode(JSON.stringify(job));
    try {
      core.FS.writeFile(jobPath, bytes);
      const status = core.callMain([`--job-json-file=${jobPath}`]);
      // The WASM CLI sends show-object's dictionary to its diagnostic stream.
      const dictionary =
        job.showObject && !stdout && /^<<[^\r\n]+>>\n$/u.test(stderr);
      if (status !== 0 || (stderr && !dictionary) || truncated) {
        if (status === 2 && /invalid password/iu.test(stderr)) {
          throw new DocumentSecurityError(
            password ? 'wrong-password' : 'password-required',
          );
        }
        if (
          /unsupported encryption|unknown encryption|unrecognized encryption/iu.test(
            stderr,
          )
        )
          throw new DocumentSecurityError('unsupported-feature');
        throw new DocumentSecurityError('invalid-pdf');
      }
      return dictionary ? stderr : stdout;
    } catch (error) {
      if (error instanceof DocumentSecurityError) throw error;
      throw new DocumentSecurityError('invalid-pdf');
    } finally {
      bytes.fill(0);
      unlink(jobPath);
      stdout = stderr = '';
      truncated = false;
    }
  }
  return {
    input(path: Slot, bytes: Uint8Array, options?: { canOwn: true }) {
      // Wipe the old slot before MEMFS replaces its backing storage.
      unlink(path);
      core.FS.writeFile(path, bytes, options);
    },
    remove: unlink,
    run,
    rewrite(inputFile: Slot, options: Job): Uint8Array<ArrayBuffer> {
      try {
        run({
          inputFile,
          outputFile: resultPath,
          streamData: 'preserve',
          removeUnreferencedResources: 'no',
          objectStreams: 'disable',
          ...options,
        });
        const { usedBytes } = core.FS.lookupPath(resultPath).node;
        if (!usedBytes) throw new DocumentSecurityError('invalid-output');
        if (usedBytes > documentSecurityPolicy.maxOutputBytes)
          throw new DocumentSecurityError('memory-pressure');
        const bytes = core.FS.readFile(resultPath);
        // MEMFS readFile allocates an exclusive Uint8Array.
        return bytes as Uint8Array<ArrayBuffer>;
      } finally {
        unlink(resultPath);
      }
    },
  };
}

type SecurityRuntime = Awaited<ReturnType<typeof openSecurityRuntime>>;

/** Pick only non-secret values from qpdf's local report. Legacy reports can contain a password. */
export function readEncryption(
  engine: SecurityRuntime,
  inputFile: Slot,
  password: string,
): PdfEncryption | undefined {
  const auth = { inputFile, password };
  const report: unknown = JSON.parse(
    engine.run({ ...auth, json: '2', jsonKey: ['encrypt'] }, password),
  );
  if (!report || typeof report !== 'object' || !('encrypt' in report))
    throw new DocumentSecurityError('invalid-pdf');
  const entry = report.encrypt as {
    encrypted?: boolean;
    ownerpasswordmatched?: boolean;
    userpasswordmatched?: boolean;
    parameters?: Record<string, unknown>;
    capabilities?: Record<string, unknown>;
  };
  if (entry?.encrypted === false) return;
  if (
    entry?.encrypted !== true ||
    (!entry.ownerpasswordmatched && !entry.userpasswordmatched)
  )
    throw new DocumentSecurityError(
      password ? 'wrong-password' : 'password-required',
    );
  const p = entry.parameters;
  const c = entry.capabilities;
  if (
    !p ||
    !c ||
    typeof p.P !== 'number' ||
    (p.P | 0) !== p.P ||
    typeof p.R !== 'number' ||
    ![2, 3, 4, 5, 6].includes(p.R) ||
    typeof p.bits !== 'number'
  )
    throw new DocumentSecurityError('unsupported-feature');
  const algorithm =
    p.R <= 3 && p.method === 'RC4' && p.bits >= 40 && p.bits <= 128
      ? 'rc4'
      : p.R === 4 &&
          p.bits === 128 &&
          p.streammethod === 'AESv2' &&
          p.stringmethod === 'AESv2' &&
          p.filemethod === 'AESv2'
        ? 'aes128'
        : p.R >= 5 &&
            p.bits === 256 &&
            p.streammethod === 'AESv3' &&
            p.stringmethod === 'AESv3' &&
            p.filemethod === 'AESv3'
          ? 'aes256'
          : 'mixed';
  const trailer = engine.run({ ...auth, showObject: 'trailer' }, password);
  const ref = /\/Encrypt\s+(\d{1,9})\s+(\d{1,5})\s+R\b/u.exec(trailer);
  if (!ref) throw new DocumentSecurityError('unsupported-feature');
  // The security dictionary is never rendered. It is queried to distinguish cleartext XMP.
  const dict = engine.run(
    { ...auth, showObject: `${ref[1]},${ref[2]}` },
    password,
  );
  if (!/\/Filter\s+\/Standard\b/u.test(dict))
    throw new DocumentSecurityError('unsupported-feature');
  const permissions: PdfPermissions = {
    print: c.printhigh === true ? 'full' : c.printlow === true ? 'low' : 'none',
    extract: c.extract === true,
    annotate: c.modifyannotations === true,
    form: c.modifyforms === true,
    assemble: c.modifyassembly === true,
    modifyOther: c.modifyother === true,
    accessibility: c.accessibility === true,
  };
  return {
    authorization: entry.ownerpasswordmatched ? 'owner' : 'user',
    permissionBits: p.P,
    revision: p.R,
    bits: p.bits,
    algorithm,
    permissions,
    encryptMetadata: !/\/EncryptMetadata\s+false\b/u.test(dict),
  };
}

export function encryptOptions(
  userPassword: string,
  ownerPassword: string,
  permissions: PdfPermissions,
  encryptMetadata: boolean,
) {
  const flag = (value: boolean) => (value ? 'y' : 'n');
  return {
    userPassword,
    ownerPassword,
    '256bit': {
      print: permissions.print,
      extract: flag(permissions.extract),
      annotate: flag(permissions.annotate),
      form: flag(permissions.form),
      assemble: flag(permissions.assemble),
      modifyOther: flag(permissions.modifyOther),
      ...(!encryptMetadata && { cleartextMetadata: '' }),
    },
  };
}
