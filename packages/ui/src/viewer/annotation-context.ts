import { createContext, useContext, type ReactNode } from 'react';
import type { PdfAnnotation } from '@pdf/pdf-core';
import type { Messages } from '@pdf/i18n';

export type AnnotationCopy = Messages['viewer']['annotation'];
export type AnnotationMode = 'select' | 'markup' | 'ink' | 'note' | 'move';
export type SelectedAnnotation = { pageId: string; id: string };
export interface AnnotationEditing {
  readonly toggle: ReactNode;
  readonly inspector: ReactNode;
  readonly text: AnnotationCopy;
  readonly mode: AnnotationMode | null;
  readonly revision: number;
  readonly selection: SelectedAnnotation | null;
  readonly color: string;
  readonly width: number;
  readonly opacity: number;
  pick(pageId: string, id: string): void;
  clear(): void;
  close(): void;
  move(pageId: string, x: number, y: number): void;
  add(pageId: string, value: PdfAnnotation): boolean;
  selectMode(mode: AnnotationMode): void;
  remove(): void;
  error(key: 'limit' | 'invalid'): void;
}
export const AnnotationContext = createContext<AnnotationEditing | null>(null);

export function AnnotationToggle() {
  return useContext(AnnotationContext)?.toggle ?? null;
}

export function AnnotationInspector() {
  return useContext(AnnotationContext)?.inspector ?? null;
}
