import { createContext } from 'react';
import type { JobContext } from '@pdf/core';
import type {
  AddedText,
  TextLayout,
  AddedGraphic,
  ShapeKind,
} from '@pdf/pdf-core';
import type { ViewerController, EditorState } from '@pdf/viewer';
import type { Messages } from '@pdf/i18n';
export type Copy = Messages['viewer']['textEditor'];
export type Selection = { pageId: string; objectId: string };
export interface Editing {
  controller: ViewerController;
  tool: 'text' | ShapeKind | null;
  placing: boolean;
  chooseTool(value: 'text' | ShapeKind): void;
  graphic: AddedGraphic | undefined;
  graphicDraft: AddedGraphic | null;
  changeGraphic(value: AddedGraphic): void;
  commitGraphic(pageId: string, value: AddedGraphic): boolean;
  importImage(
    input: File | ((context: JobContext) => Promise<File>),
  ): Promise<void>;
  rejectImageDrop(): void;
  chooseImage(): Promise<void>;
  imagePhase: 'choosing' | 'preparing' | null;
  imageError: string;
  reorder(move: 'forward' | 'backward' | 'front' | 'back'): void;
  edit: EditorState;
  text: Copy;
  enabled: boolean;
  mode: boolean;
  setMode(value: boolean): void;
  showProperties: boolean;
  setShowProperties(value: boolean): void;
  selection: Selection | null;
  select(value: Selection | null): void;
  draft: AddedText | null;
  layout: TextLayout | null;
  busy: boolean;
  error: string;
  object: AddedText | undefined;
  place(index: number, x: number, y: number): void;
  begin(pageId: string, object: AddedText): void;
  change(value: Partial<AddedText>): void;
  apply(): void;
  cancel(): void;
  remove(): void;
  duplicate(): void;
  commit(pageId: string, object: AddedText): Promise<void>;
}
export const EditingContext = createContext<Editing | null>(null);
