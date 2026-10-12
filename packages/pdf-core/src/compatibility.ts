import { MutationError } from './mutation';

export type CapabilityReason =
  | 'page-geometry-invalid'
  | 'annotation-geometry'
  | 'destination-geometry'
  | 'annotation-unsupported'
  | 'annotation-relationship'
  | 'action-unsafe'
  | 'uri-unsafe'
  | 'catalog-unknown'
  | 'catalog-conflict'
  | 'forms-simple'
  | 'forms-complex'
  | 'forms-xfa'
  | 'signature-signed'
  | 'signature-certified'
  | 'signature-field'
  | 'tagged'
  | 'attachment'
  | 'layered'
  | 'destination-invalid'
  | 'outline-invalid'
  | 'page-label-invalid'
  | 'structure-limit';
/** Static reason/detail identifiers only; never log document text, paths, URLs or field values. */
export class CompatibilityError extends MutationError {
  constructor(
    readonly reason: CapabilityReason,
    readonly feature?: string,
  ) {
    super('unsupported-feature');
    this.name = 'CompatibilityError';
  }
}
export interface CompatibilitySummary {
  readonly annotations: number;
  readonly internalLinks: number;
  readonly outlines: number;
  readonly pageLabels: boolean;
}
