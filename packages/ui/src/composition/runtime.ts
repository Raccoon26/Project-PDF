import type {
  PdfBatchSaveTarget,
  PdfCompositionEngine,
  PdfDocumentSource,
} from '@pdf/pdf-core';
export interface CompositionRuntime {
  createCompositionEngine(): Promise<PdfCompositionEngine>;
  batchSaveTarget: PdfBatchSaveTarget;
  chooseMany?(title: string): Promise<readonly PdfDocumentSource[]>;
  listenManyDrops?(
    receive: (sources: readonly PdfDocumentSource[]) => void,
    fail: () => void,
  ): Promise<() => void>;
}
export type LeaveGuard = (
  action: () => void,
  preservesDocument?: boolean,
) => void;
export type RegisterGuard = (guard: LeaveGuard) => () => void;
