import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  decodePDFRawStream,
  degrees,
  rgb,
} from 'pdf-lib';
import { expect, it } from 'vitest';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { exportSearchablePdf } from '../../packages/mutation/src/ocr-output';
import type { OcrRegion, OcrTextLayerPage } from '@pdf/pdf-core';

const require = createRequire(
  new URL('../../packages/mutation/package.json', import.meta.url),
);
const font = (file: string) => readFile(join('assets/fonts', file));
const wasm = () =>
  readFile(require.resolve('@embedpdf/engine-runtime-wasm32/embedpdf.wasm'));
const line = (text: string, box: OcrRegion['box']): OcrRegion => ({
  text,
  confidence: 90,
  box,
  quad: [
    [box[0], box[3]],
    [box[2], box[3]],
    [box[2], box[1]],
    [box[0], box[1]],
  ],
});
const fold = (text: string) => text.replace(/\s/gu, '');

it('creates invisible, independently extractable multilingual text without changing page pixels or original image streams', async () => {
  const doc = await PDFDocument.create();
  doc.setTitle('Synthetic scan');
  const image = await doc.embedPng(
    await readFile('tests/fixtures/source/images/alpha.png'),
  );
  const page = doc.addPage([300, 400]);
  page.drawImage(image, { x: 30, y: 170, width: 200, height: 100 });
  page.setCropBox(10, 20, 280, 360);
  const second = doc.addPage([300, 400]);
  second.drawRectangle({
    x: 20,
    y: 40,
    width: 200,
    height: 280,
    color: rgb(0.9, 0.9, 0.9),
  });
  second.setRotation(degrees(0));
  const third = doc.addPage([300, 400]);
  const field = doc.getForm().createTextField('entry');
  field.setText('Preserved form value');
  field.addToPage(third, { x: 30, y: 200, width: 200, height: 24 });
  const source = await doc.save();
  const layers: OcrTextLayerPage[] = [
    {
      index: 0,
      language: 'jpn+kor+eng',
      lines: [line('OCR 日本語 한국어 ¥￥123ＡA', [30, 250, 240, 272])],
    },
    {
      index: 1,
      language: 'jpn_vert',
      lines: [
        line('日本語の文章', [210, 150, 235, 330]),
        line('東京から通知', [155, 150, 180, 330]),
      ],
    },
  ];
  const output = await exportSearchablePdf(
    source,
    layers,
    font,
    () => {},
    await wasm(),
  );
  const folder = await mkdtemp(join(tmpdir(), 'searchable-ocr-'));
  const before = join(folder, 'original.pdf'),
    after = join(folder, 'searchable.pdf');
  await writeFile(before, source);
  await writeFile(after, output);
  execFileSync('qpdf', ['--check', after]);
  const text = execFileSync('pdftotext', ['-enc', 'UTF-8', after, '-'], {
    encoding: 'utf8',
  });
  expect(fold(text)).toBe(
    fold(
      layers.flatMap((p) => p.lines.map((l) => l.text)).join('') +
        'Preserved form value',
    ),
  );
  const loading = getDocument({ data: new Uint8Array(output), verbosity: 0 });
  try {
    const reopened = await loading.promise;
    for (const layer of layers) {
      const content = await (
        await reopened.getPage(layer.index + 1)
      ).getTextContent({ disableNormalization: true });
      expect(
        fold(
          content.items
            .flatMap((item) => ('str' in item ? [item.str] : []))
            .join(''),
        ),
      ).toBe(fold(layer.lines.map((line) => line.text).join('')));
    }
  } finally {
    await loading.destroy();
  }
  for (const n of ['1', '2', '3']) {
    const render = (file: string) =>
      execFileSync('pdftoppm', ['-f', n, '-l', n, '-r', '72', '-png', file]);
    expect(render(after)).toEqual(render(before));
  }
  expect((await PDFDocument.load(output)).getTitle()).toBe('Synthetic scan');
  expect(
    (await PDFDocument.load(output)).getForm().getTextField('entry').getText(),
  ).toBe('Preserved form value');
  await expect(
    exportSearchablePdf(output, layers, font, () => {}, await wasm()),
  ).rejects.toMatchObject({ code: 'invalid-operation' });
}, 60_000);

it('refuses overlapping existing text and accepts an independent region', async () => {
  const doc = await PDFDocument.create();
  doc
    .addPage([300, 400])
    .drawText('Existing content', { x: 25, y: 320, size: 16 });
  const source = await doc.save();
  const plan = {
    index: 0,
    language: 'eng' as const,
    region: true as const,
    lines: [line('Scanned region', [25, 150, 200, 175])],
  };
  const asset = await wasm();
  await expect(
    exportSearchablePdf(
      source,
      [{ ...plan, lines: [line('Existing content', [25, 315, 200, 340])] }],
      font,
      () => {},
      asset,
    ),
  ).rejects.toMatchObject({ code: 'invalid-operation' });
  expect(
    await exportSearchablePdf(source, [plan], font, () => {}, asset),
  ).toBeInstanceOf(Uint8Array);
}, 60_000);

it('adds a new searchable page in a second pass with a distinct standard font subset tag', async () => {
  const doc = await PDFDocument.create();
  doc.addPage([300, 400]);
  doc.addPage([300, 400]);
  const asset = await wasm();
  const first = await exportSearchablePdf(
    await doc.save(),
    [
      {
        index: 0,
        language: 'eng',
        lines: [line('First pass', [25, 150, 200, 175])],
      },
    ],
    font,
    () => {},
    asset,
  );
  const second = await exportSearchablePdf(
    first,
    [
      {
        index: 1,
        language: 'jpn+kor+eng',
        lines: [line('追加 한국어 ¥', [25, 150, 200, 175])],
      },
    ],
    font,
    () => {},
    asset,
  );
  const output = await PDFDocument.load(second);
  const fonts = new Set(
    output.context.enumerateIndirectObjects().flatMap(([, object]) => {
      if (
        !(object instanceof PDFDict) ||
        object.get(PDFName.of('Subtype')) !== PDFName.of('Type0')
      )
        return [];
      return [object.get(PDFName.of('BaseFont'))!.toString()];
    }),
  );
  expect(fonts.size).toBe(2);
  expect(
    [...fonts].every((name) =>
      /^\/[A-Z]{6}\+NotoSansCJKjp-Regular$/u.test(name),
    ),
  ).toBe(true);
  const folder = await mkdtemp(join(tmpdir(), 'searchable-ocr-repeat-'));
  const path = join(folder, 'second.pdf');
  await writeFile(path, second);
  execFileSync('qpdf', ['--check', path]);
  expect(
    fold(
      execFileSync('pdftotext', ['-enc', 'UTF-8', path, '-'], {
        encoding: 'utf8',
      }),
    ),
  ).toBe('Firstpass追加한국어¥');
}, 60_000);

it('blocks encrypted, signed and tagged files before writing text', async () => {
  const plan = [
    {
      index: 0,
      language: 'eng' as const,
      lines: [line('Protected', [25, 150, 200, 175])],
    },
  ];
  const asset = await wasm();
  for (const [name, code] of [
    ['password.pdf', 'encrypted'],
    ['signatures/certified.pdf', 'unsupported-feature'],
    ['signatures/approval.pdf', 'unsupported-feature'],
  ] as const) {
    const input = await readFile(join('tests/fixtures/source', name));
    await expect(
      exportSearchablePdf(input, plan, font, () => {}, asset),
    ).rejects.toMatchObject({ code });
  }
  const tagged = await PDFDocument.create();
  tagged.addPage([300, 400]);
  tagged.catalog.set(
    PDFName.of('StructTreeRoot'),
    tagged.context.obj({ Type: 'StructTreeRoot' }),
  );
  await expect(
    exportSearchablePdf(await tagged.save(), plan, font, () => {}, asset),
  ).rejects.toMatchObject({ reason: 'tagged' });
});

it('retains Unicode composition, explicit UserUnit and rotated nonzero CropBox', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([320, 400]);
  page.setCropBox(10, 30, 300, 360);
  page.setRotation(degrees(90));
  page.node.set(PDFName.of('UserUnit'), doc.context.obj(2));
  const source = await doc.save();
  const value = 'Cafe\u0301 ＡＡ A ¥￥';
  const region = {
    ...line(value, [30, 50, 55, 230]),
    quad: [
      [30, 50],
      [30, 230],
      [55, 230],
      [55, 50],
    ] as const,
  };
  const bytes = await exportSearchablePdf(
    source,
    [{ index: 0, language: 'eng', lines: [region] }],
    font,
    () => {},
    await wasm(),
  );
  const task = getDocument({ data: new Uint8Array(bytes), verbosity: 0 });
  try {
    const parsed = await task.promise;
    const sheet = await parsed.getPage(1);
    expect(sheet.userUnit).toBe(2);
    expect(sheet.rotate).toBe(90);
    const content = await sheet.getTextContent({ disableNormalization: true });
    expect(
      fold(
        content.items
          .flatMap((item) => ('str' in item ? [item.str] : []))
          .join(''),
      ),
    ).toBe(fold(value));
  } finally {
    await task.destroy();
  }
});

it('keeps fragmented Japanese OCR on its printed row before the following line', async () => {
  const doc = await PDFDocument.create();
  doc.addPage([640, 980]).setRotation(degrees(90));
  const row = (value: string, box: OcrRegion['box']): OcrRegion => ({
    ...line(value, box),
    quad: [
      [box[0], box[1]],
      [box[0], box[3]],
      [box[2], box[3]],
      [box[2], box[1]],
    ],
  });
  const lines = [
    row('施設利用に関するお知らせ', [70, 55, 112, 440]),
    row('東京都干代田区日比谷公園 1 番地', [180, 55, 214, 510]),
    row('2', [290, 55, 312, 75]),
    row('つ下', [293, 82, 322, 125]),
    row('エゴ', [288, 135, 322, 185]),
    row('ン', [295, 193, 320, 220]),
    row('mM', [294, 230, 317, 271]),
    row('|', [287, 280, 322, 296]),
    row('還', [292, 310, 323, 349]),
    row('(木)', [299, 420, 324, 478]),
    row('旧字体の例 : 國、學、欄、合。', [395, 55, 421, 420]),
  ];
  const bytes = await exportSearchablePdf(
    await doc.save(),
    [{ index: 0, language: 'jpn', lines }],
    font,
    () => {},
    await wasm(),
  );
  const folder = await mkdtemp(join(tmpdir(), 'searchable-ocr-row-'));
  const path = join(folder, 'row.pdf');
  await writeFile(path, bytes);
  execFileSync('qpdf', ['--check', path]);
  expect(
    fold(
      execFileSync('pdftotext', ['-enc', 'UTF-8', path, '-'], {
        encoding: 'utf8',
      }),
    ),
  ).toBe(fold(lines.map((line) => line.text).join('')));
  const output = await PDFDocument.load(bytes);
  const contents = output
    .getPage(0)
    .node.lookup(PDFName.of('Contents'), PDFArray);
  const stream = contents.lookup(contents.size() - 1, PDFRawStream);
  const commands = new TextDecoder().decode(
    decodePDFRawStream(stream).decode(),
  );
  expect(commands.match(/^BT$/gmu)).toHaveLength(4);
}, 60_000);

it('records reviewed block order and mixed writing modes with a shared descendant font', async () => {
  const doc = await PDFDocument.create();
  doc.addPage([450, 500]);
  const source = await doc.save();
  const lines: OcrRegion[] = [
    {
      ...line('右側の本文', [330, 200, 355, 430]),
      language: 'jpn_vert',
      layoutGroup: 0,
    },
    {
      ...line('左側の本文', [250, 200, 275, 430]),
      language: 'jpn_vert',
      layoutGroup: 0,
    },
    {
      ...line('Footer 한국어 USD 125.50', [35, 40, 260, 65]),
      language: 'jpn+kor+eng',
      layoutGroup: 1,
    },
  ];
  const bytes = await exportSearchablePdf(
    source,
    [{ index: 0, language: 'jpn+eng', structured: true, lines }],
    font,
    () => {},
    await wasm(),
  );
  const folder = await mkdtemp(join(tmpdir(), 'structured-ocr-'));
  const path = join(folder, 'mixed.pdf');
  await writeFile(path, bytes);
  execFileSync('qpdf', ['--check', path]);
  const text = execFileSync('pdftotext', ['-enc', 'UTF-8', path, '-'], {
    encoding: 'utf8',
  });
  expect([...fold(text)].sort().join('')).toBe(
    [...fold(lines.map((item) => item.text).join(''))].sort().join(''),
  );
  const output = await PDFDocument.load(bytes);
  const fonts = output
    .getPage(0)
    .node.Resources()!
    .lookup(PDFName.of('Font'), PDFDict);
  const dictionaries = fonts
    .entries()
    .map(([, value]) => output.context.lookup(value, PDFDict));
  expect(
    dictionaries
      .map((dict) => dict.get(PDFName.of('Encoding'))?.toString())
      .sort(),
  ).toEqual(['/Identity-H', '/Identity-V']);
  expect(
    new Set(
      dictionaries.map((dict) =>
        dict.lookup(PDFName.of('DescendantFonts'), PDFArray).get(0).toString(),
      ),
    ).size,
  ).toBe(1);
  const streams = output
    .getPage(0)
    .node.lookup(PDFName.of('Contents'), PDFArray);
  const commands = new TextDecoder().decode(
    decodePDFRawStream(
      streams.lookup(streams.size() - 1, PDFRawStream),
    ).decode(),
  );
  expect(commands.match(/^\/PDFNekoOCR\d+ 1 Tf$/gmu)).toEqual([
    '/PDFNekoOCR1 1 Tf',
    '/PDFNekoOCR1 1 Tf',
    '/PDFNekoOCR0 1 Tf',
  ]);
  // Repeated export cannot add a second copy of reviewed text.
  await expect(
    exportSearchablePdf(
      bytes,
      [{ index: 0, language: 'jpn+eng', structured: true, lines }],
      font,
      () => {},
      await wasm(),
    ),
  ).rejects.toMatchObject({ code: 'invalid-operation' });
}, 60_000);

it('preserves PDF.js logical vertical order while Poppler uses its spatial column order', async () => {
  const doc = await PDFDocument.create();
  doc.addPage([450, 500]);
  const source = await doc.save();
  const original = [
    line('右側の本文', [330, 200, 355, 430]),
    line('左側の本文', [250, 200, 275, 430]),
  ];
  const asset = await wasm();
  const folder = await mkdtemp(join(tmpdir(), 'vertical-order-probe-'));
  for (const [name, lines] of [
    ['normal', original],
    ['reversed', [...original].reverse()],
  ] as const) {
    const bytes = await exportSearchablePdf(
      source,
      [{ index: 0, language: 'jpn_vert', lines }],
      font,
      () => {},
      asset,
    );
    const path = join(folder, `${name}.pdf`);
    await writeFile(path, bytes);
    execFileSync('qpdf', ['--check', path]);
    expect(
      fold(
        execFileSync('pdftotext', ['-enc', 'UTF-8', path, '-'], {
          encoding: 'utf8',
        }),
      ),
    ).toBe(fold(original.map((item) => item.text).join('')));
    const task = getDocument({ data: new Uint8Array(bytes), verbosity: 0 });
    try {
      const content = await (
        await (await task.promise).getPage(1)
      ).getTextContent({ disableNormalization: true });
      expect(
        fold(
          content.items
            .flatMap((item) => ('str' in item ? [item.str] : []))
            .join(''),
        ),
      ).toBe(fold(lines.map((item) => item.text).join('')));
    } finally {
      await task.destroy();
    }
  }
}, 60_000);
