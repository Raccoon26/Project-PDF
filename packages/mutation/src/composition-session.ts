import {
  CompatibilityError,
  MutationError,
  compositionPolicy,
  mutationErrorCode,
  mutationPolicy,
  type CompatibilityWarning,
  type CompositionProgress,
} from '@pdf/pdf-core';
import { inspectStructuralCompatibility } from './form-structure';
import { composePdf, type ParsedSource } from './composition-backend';
import { loadLocalPdf } from './load-pdf';
import { requireNoHistoricalSignature } from './signature-structure';
import type {
  CompositionInput,
  CompositionOutput,
} from './composition-protocol';

/** Worker-side sequential parser/serializer. One pending chunk or output acknowledgment at a time. */
export class CompositionSession {
  private start: Extract<CompositionInput, { kind: 'start' }> | undefined;
  private buffer: Uint8Array<ArrayBuffer> | undefined;
  private parsed: ParsedSource[] = [];
  private sourceIndex = 0;
  private offset = 0;
  private busy = false;
  private stopped = false;
  private pendingOutput: number | undefined;
  private outputIndex = 0;
  private outputBytes = 0;
  private completedPages = 0;
  private warnings = new Set<CompatibilityWarning>();
  constructor(
    private readonly send: (
      message: CompositionOutput,
      transfer?: Transferable[],
    ) => void,
  ) {}
  async receive(message: CompositionInput): Promise<void> {
    if (this.stopped) return;
    if (this.busy) {
      this.fail(new MutationError('invalid-operation'));
      return;
    }
    this.busy = true;
    try {
      if (message.kind === 'start') {
        if (this.start) throw new MutationError('invalid-operation');
        this.validateStart(message);
        this.start = message;
        this.readNext();
      } else if (message.kind === 'chunk') {
        const expected = Math.min(
          mutationPolicy.chunkBytes,
          (this.buffer?.length ?? 0) - this.offset,
        );
        if (
          !this.buffer ||
          message.sourceIndex !== this.sourceIndex ||
          message.offset !== this.offset ||
          message.bytes.length !== expected ||
          expected < 1
        )
          throw new MutationError('invalid-pdf');
        this.buffer.set(message.bytes, this.offset);
        this.offset += message.bytes.length;
        if (this.offset === this.buffer.length) await this.parse();
        else this.requestChunk();
      } else {
        if (this.pendingOutput !== message.outputIndex)
          throw new MutationError('invalid-operation');
        this.pendingOutput = undefined;
        this.outputIndex++;
        await this.produce();
      }
    } catch (error) {
      this.fail(error);
    } finally {
      this.busy = false;
    }
  }
  private validateStart(
    message: Extract<CompositionInput, { kind: 'start' }>,
  ): void {
    const { sources, outputs } = message;
    if (
      !sources.length ||
      sources.length > compositionPolicy.maxSources ||
      new Set(sources.map((s) => s.id)).size !== sources.length
    )
      throw new MutationError('invalid-operation');
    let size = 0;
    for (const source of sources) {
      if (!source.id || !Number.isSafeInteger(source.size) || source.size < 1)
        throw new MutationError('invalid-pdf');
      size += source.size;
    }
    if (size > compositionPolicy.maxAggregateSourceBytes)
      throw new MutationError('memory-pressure');
    if (!outputs) {
      if (sources.length !== 1) throw new MutationError('invalid-operation');
      return;
    }
    if (
      sources.some((source) => !source.fingerprint) ||
      !outputs.length ||
      outputs.length > compositionPolicy.maxOutputs ||
      outputs.reduce((sum, output) => sum + output.pages.length, 0) >
        compositionPolicy.maxPages ||
      outputs.some((output) => !output.pages.length)
    )
      throw new MutationError('invalid-operation');
  }
  private readNext(): void {
    const source = this.start!.sources[this.sourceIndex]!;
    this.buffer = new Uint8Array(source.size);
    this.offset = 0;
    this.requestChunk();
  }
  private requestChunk(): void {
    this.send({
      kind: 'read',
      sourceIndex: this.sourceIndex,
      offset: this.offset,
      length: Math.min(
        mutationPolicy.chunkBytes,
        this.buffer!.length - this.offset,
      ),
    });
  }
  private async parse(): Promise<void> {
    const descriptor = this.start!.sources[this.sourceIndex]!;
    const fingerprint = Array.from(
      new Uint8Array(await crypto.subtle.digest('SHA-256', this.buffer!)),
      (byte) => byte.toString(16).padStart(2, '0'),
    ).join('');
    if (descriptor.fingerprint && descriptor.fingerprint !== fingerprint)
      throw new MutationError('invalid-pdf');
    const pdf = await loadLocalPdf(this.buffer!);
    const compatibility = inspectStructuralCompatibility(pdf);
    requireNoHistoricalSignature(this.buffer!);
    this.buffer = undefined;
    if (this.stopped) return;
    if (!this.start!.outputs) {
      this.send({
        kind: 'inspection',
        pageCount: pdf.getPageCount(),
        fingerprint,
        compatibility: compatibility.summary,
      });
      this.clear();
      return;
    }
    this.parsed.push({
      id: descriptor.id,
      name: descriptor.name,
      pdf,
      compatibility,
    });
    this.sourceIndex++;
    this.progress('reading');
    if (this.sourceIndex < this.start!.sources.length) this.readNext();
    else await this.produce();
  }
  private progress(stage: CompositionProgress['stage']): void {
    this.send({
      kind: 'progress',
      value: {
        stage,
        completedPages: this.completedPages,
        totalPages: this.start!.outputs!.reduce(
          (sum, output) => sum + output.pages.length,
          0,
        ),
        completedOutputs: this.outputIndex,
        totalOutputs: this.start!.outputs!.length,
      },
    });
  }
  private async produce(): Promise<void> {
    const output = this.start!.outputs![this.outputIndex];
    if (!output) {
      this.send({ kind: 'done', warnings: [...this.warnings] });
      this.clear();
      return;
    }
    this.progress('composing');
    const result = await composePdf(
      this.parsed,
      output.pages,
      output.name,
      (value) => {
        if (!this.stopped && value >= 0.85) this.progress('validating');
      },
    );
    if (this.stopped) return;
    this.outputBytes += result.bytes.length;
    if (this.outputBytes > compositionPolicy.maxAggregateOutputBytes)
      throw new MutationError('memory-pressure');
    for (const warning of result.warnings) this.warnings.add(warning);
    this.completedPages += output.pages.length;
    this.pendingOutput = this.outputIndex;
    this.progress('saving');
    this.send(
      { kind: 'output', outputIndex: this.outputIndex, bytes: result.bytes },
      [result.bytes.buffer],
    );
  }
  private fail(error: unknown): void {
    if (!this.stopped)
      this.send({
        kind: 'error',
        code: mutationErrorCode(error),
        ...(error instanceof CompatibilityError
          ? { reason: error.reason }
          : {}),
      });
    this.clear();
  }
  private clear(): void {
    this.stopped = true;
    this.buffer = undefined;
    this.parsed = [];
    this.start = undefined;
    this.warnings.clear();
  }
}
