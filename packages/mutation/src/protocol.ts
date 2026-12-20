import type {
  LogicalPage,
  PdfPageGeometry,
  MutationErrorCode,
  CapabilityReason,
  CompatibilitySummary,
  CompatibilityWarning,
  PdfAnnotation,
  NavigationEdits,
  PdfNavigation,
  Decoration,
  DecorationPlan,
  DigitalSignatureReport,
  FormPlan,
  PdfForms,
  OcrTextLayerPage,
} from '@pdf/pdf-core';
export type WorkerInput =
  | {
      kind: 'start';
      size: number;
      fingerprint?: string;
      pages?: readonly LogicalPage[];
      navigation?: NavigationEdits;
      decorations?: DecorationPlan;
      forms?: FormPlan;
      ocr?: readonly OcrTextLayerPage[];
    }
  | { kind: 'chunk'; offset: number; bytes: Uint8Array<ArrayBuffer> };
export type WorkerOutput =
  | { kind: 'read'; offset: number; length: number }
  | { kind: 'progress'; value: number }
  | {
      kind: 'inspection';
      geometries?: readonly PdfPageGeometry[];
      pageCount: number;
      fingerprint: string;
      compatibility?: CompatibilitySummary;
      annotations?: readonly (readonly PdfAnnotation[])[];
      annotationOnly?: CapabilityReason;
      navigation?: PdfNavigation;
      decorations?: readonly Decoration[];
      foreignWatermarks?: number;
      signatures?: DigitalSignatureReport;
      editRestriction?: CapabilityReason;
      forms?: PdfForms;
    }
  | {
      kind: 'result';
      bytes: Uint8Array<ArrayBuffer>;
      warnings?: readonly CompatibilityWarning[];
    }
  | { kind: 'error'; code: MutationErrorCode; reason?: CapabilityReason };
