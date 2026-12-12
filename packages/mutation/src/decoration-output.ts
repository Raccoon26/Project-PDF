import {
  PDFDict,
  PDFRawStream,
  type PDFDocument,
  type PDFRef,
  type PDFPage,
} from 'pdf-lib';
import {
  MutationError,
  decorationPolicy,
  decorationBoxes,
  decorationMatrices,
  decorationTextBox,
  validateDecorations,
  identityMatrix,
  type Decoration,
  type DecorationPlan,
  type DecorationFields,
} from '@pdf/pdf-core';
import {
  artifactStart,
  watermarkStart,
  contents,
  groupDescriptor,
  guardKey,
  key,
  ownerKey,
  tileCommand,
  readDecorationGraph,
  decorationTag,
} from './decoration-pdf';
import { readPageGeometry } from './page-geometry';
import { GraphicOutput } from './graphic-output';
import { TextOutput } from './text-output';
import type { FontProvider } from './text-layout';

type Form = { readonly ref: PDFRef; readonly height: number };
interface GroupOutput {
  readonly group: Decoration;
  readonly count: number;
  readonly descriptor: Promise<PDFRef>;
  readonly forms: Map<string, Promise<Form>>;
}

/** Forms and font/image programs live in one output context and are shared between pages. */
export class DecorationOutput {
  private readonly byPage = new Map<
    string,
    {
      index: number;
      label: string;
      groups: { output: GroupOutput; ordinal: number }[];
    }
  >();
  private readonly graphics: GraphicOutput;
  private readonly text: TextOutput;
  private readonly marks = new Map<string, number>();
  private tiles = 0;
  constructor(
    private readonly pdf: PDFDocument,
    private readonly plan: DecorationPlan,
    font?: FontProvider,
    graphics = new GraphicOutput(pdf),
    text = new TextOutput(
      pdf,
      font ?? (() => Promise.reject(new MutationError('unsupported-feature'))),
    ),
  ) {
    this.graphics = graphics;
    this.text = text;
    validateDecorations(plan.groups);
    if (!plan.pages.length || plan.pages.length > decorationPolicy.maxPages)
      throw new MutationError('invalid-operation');
    for (const [index, page] of plan.pages.entries()) {
      if (this.byPage.has(page.id) || typeof page.label !== 'string')
        throw new MutationError('invalid-operation');
      this.byPage.set(page.id, { index, label: page.label, groups: [] });
    }
    const images = new Map<Blob, Promise<PDFRef>>();
    for (const group of plan.groups) {
      const targets = group.pageIds
        .flatMap((id) => {
          const page = this.byPage.get(id);
          return page ? [page] : [];
        })
        .sort((a, b) => a.index - b.index);
      if (!targets.length) continue;
      const descriptor = groupDescriptor(pdf, group, images);
      // A rejected asset request is owned by the first append of this group.
      void descriptor.catch(() => {});
      const output = {
        group,
        descriptor,
        forms: new Map<string, Promise<Form>>(),
        count: targets.length,
      };
      targets.forEach((page, i) =>
        page.groups.push({ output, ordinal: i + 1 }),
      );
    }
  }
  async append(page: PDFPage, id: string): Promise<void> {
    const entry = this.byPage.get(id);
    if (!entry || !entry.groups.length) return;
    const geometry = readPageGeometry(page);
    const context = this.pdf.context;
    const resources = page.node.Resources()?.clone(context) ?? context.obj({});
    const xobjects =
      resources.lookupMaybe(key('XObject'), PDFDict)?.clone(context) ??
      context.obj({});
    const background: PDFRef[] = [],
      foreground: PDFRef[] = [];
    let serial = 0;
    for (const { output, ordinal } of entry.groups) {
      const { group } = output;
      const fields: DecorationFields = {
        physical: entry.index + 1,
        selected: ordinal,
        count: output.count,
        total: this.plan.pages.length,
        label: entry.label,
      };
      let commands = '';
      for (const box of decorationBoxes(group, geometry, fields)) {
        const cacheKey = JSON.stringify([
          box.width,
          box.height,
          box.text,
          box.position.horizontal,
          box.rule,
        ]);
        let found = output.forms.get(cacheKey);
        if (!found) {
          found =
            group.kind === 'image' && box.text === undefined
              ? this.graphics
                  .decorationForm(
                    {
                      kind: 'image',
                      id: group.id,
                      matrix: identityMatrix,
                      asset: group.asset,
                      width: box.width,
                      height: box.height,
                      opacity: group.opacity,
                      aspectLocked: true,
                    },
                    group.crop,
                  )
                  .then((ref) => ({ ref, height: box.height }))
              : group.kind === 'ink' && box.text === undefined
                ? Promise.resolve({
                    ref: this.graphics.inkDecorationForm(
                      group.ink,
                      box.width,
                      box.height,
                      group.opacity,
                    ),
                    height: box.height,
                  })
                : this.text.decorationForm(
                    decorationTextBox(group, box),
                    group.opacity,
                    !!box.rule,
                  );
          output.forms.set(cacheKey, found);
        }
        const form = await found;
        const object = context.lookup(form.ref);
        if (!(object instanceof PDFRawStream))
          throw new MutationError('invalid-output');
        object.dict.set(ownerKey, await output.descriptor);
        let name: string;
        do {
          name = `PND${serial++}`;
        } while (xobjects.has(key(name)));
        xobjects.set(key(name), form.ref);
        const matrices = decorationMatrices(
          group,
          geometry,
          { ...box, height: form.height },
          true,
        );
        this.tiles += matrices.length;
        if (this.tiles > decorationPolicy.maxMarks)
          throw new MutationError('memory-pressure');
        commands += matrices
          .map((matrix) => tileCommand(matrix, name))
          .join('');
      }
      if (!commands) continue;
      this.marks.set(group.id, (this.marks.get(group.id) ?? 0) + 1);
      const start =
        group.kind === 'text' || group.kind === 'image' || group.kind === 'ink'
          ? watermarkStart
          : artifactStart;
      const stream = context.register(
        context.stream(
          start +
            `/${decorationTag(group.id)} <<>> BDC\n` +
            commands +
            'EMC\nEMC\n',
          {
            [ownerKey.decodeText()]: await output.descriptor,
          },
        ),
      );
      (group.layer === 'background' ? background : foreground).push(stream);
    }
    if (!background.length && !foreground.length) return;
    resources.set(key('XObject'), xobjects);
    page.node.set(key('Resources'), resources);
    const original = contents(this.pdf, page);
    const guard = (direction: 'q' | 'Q') =>
      context.register(
        context.stream(direction + '\n', {
          [guardKey.decodeText()]: key(direction),
        }),
      );
    page.node.set(
      key('Contents'),
      context.obj([
        ...background,
        ...(original.length ? [guard('q'), ...original, guard('Q')] : []),
        ...foreground,
      ]),
    );
  }
  async verify(pdf: PDFDocument): Promise<void> {
    await this.text.verify(pdf);
    this.graphics.verify(pdf);
    const reopened = readDecorationGraph(pdf).groups;
    if (
      reopened.length !== this.marks.size ||
      reopened.some(
        (group) => this.marks.get(group.id) !== group.pageIds.length,
      )
    )
      throw new MutationError('invalid-output');
  }
}
