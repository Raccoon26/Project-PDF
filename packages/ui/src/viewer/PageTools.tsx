import { GeometryTools } from './GeometryTools';
import { useState } from 'react';
import { Modal } from './Modal';
export { Modal } from './Modal';
import type { Messages } from '@pdf/i18n';
import type {
  EditorState,
  ManagementState,
  PageManagementController,
  PageEditor,
  ViewerController,
} from '@pdf/viewer';
type Text = Messages['viewer']['management'];
export function PageTools({
  editor,
  edit,
  manager,
  management,
  text,
  controller,
  viewerText,
}: {
  editor: PageEditor;
  controller: ViewerController;
  viewerText: Messages['viewer'];
  edit: EditorState;
  manager: PageManagementController;
  management: ManagementState;
  text: Text;
}) {
  const [deleting, setDeleting] = useState(false);
  const [position, setPosition] = useState('1');
  const ready = management.phase === 'ready';
  const pagesEditable = ready && !management.annotationOnly;
  const selected = edit.selected.size;
  const disabled = !pagesEditable || !selected;
  return (
    <div className="page-tools">
      <div className="page-toolbar">
        <div className="page-actions" role="group" aria-label={text.pages}>
          <strong aria-live="polite">
            {selected === 1
              ? text.selectedOne
              : text.selected.replace('{count}', String(selected))}
          </strong>
          <button
            type="button"
            onClick={() => editor.selectAll()}
            disabled={!pagesEditable}
          >
            {text.selectAll}
          </button>
          <button
            type="button"
            onClick={() => editor.clearSelection()}
            disabled={!selected}
          >
            {text.clear}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => manager.apply({ kind: 'rotate', degrees: -90 })}
          >
            <span aria-hidden="true">↶ </span>
            {text.rotateLeft}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => manager.apply({ kind: 'rotate', degrees: 90 })}
          >
            <span aria-hidden="true">↷ </span>
            {text.rotateRight}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setDeleting(true)}
          >
            <span aria-hidden="true">− </span>
            {text.delete}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => manager.apply({ kind: 'duplicate' })}
          >
            <span aria-hidden="true">＋ </span>
            {text.duplicate}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => void manager.export(true, text.saveTitle)}
          >
            <span aria-hidden="true">⇥ </span>
            {text.extract}
          </button>
          <GeometryTools
            editor={editor}
            manager={manager}
            controller={controller}
            text={viewerText}
            ready={pagesEditable}
          />
        </div>
        <div className="document-actions">
          <button
            type="button"
            disabled={!ready || !edit.canUndo}
            onClick={() => manager.undo()}
          >
            <span aria-hidden="true">↶ </span>
            {text.undo}
          </button>
          <button
            type="button"
            disabled={!ready || !edit.canRedo}
            onClick={() => manager.redo()}
          >
            <span aria-hidden="true">↷ </span>
            {text.redo}
          </button>
          <button
            className="primary-action"
            type="button"
            disabled={!ready || (!!management.annotationOnly && !edit.dirty)}
            onClick={() => void manager.export(false, text.saveTitle)}
          >
            <span aria-hidden="true">↓ </span>
            {text.save}
          </button>
        </div>
      </div>
      <details>
        <summary>{text.more}</summary>
        <p className="selection-help">{text.selectionHelp}</p>
        <form
          className="page-actions"
          onSubmit={(event) => {
            event.preventDefault();
            manager.apply({ kind: 'reorder', before: Number(position) - 1 });
          }}
        >
          <label>
            {text.moveBefore}{' '}
            <input
              type="number"
              min={1}
              max={edit.pages.length + 1}
              value={position}
              onChange={(event) => setPosition(event.target.value)}
              required
            />
          </label>
          <button type="submit" disabled={disabled}>
            {text.move}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              manager.apply({ kind: 'reorder', before: edit.pages.length })
            }
          >
            {text.moveEnd}
          </button>
        </form>
      </details>
      {management.phase === 'checking' && <p role="status">{text.checking}</p>}
      {management.phase === 'unavailable' && <p>{text.readOnly}</p>}
      {management.annotationOnly && (
        <p role="status">
          {editor.hasNavigation()
            ? viewerText.navigation.limited
            : viewerText.annotation.annotationOnly}{' '}
          {text.capabilities[management.annotationOnly]}
        </p>
      )}
      {management.error && (
        <p role="alert">
          {management.reason
            ? text.capabilities[management.reason]
            : text.errors[management.error]}
        </p>
      )}
      {management.internalLinks && <p>{text.linkPolicy}</p>}
      {management.warnings.map((warning) => (
        <p role="status" key={warning}>
          {text.warnings[warning]}
        </p>
      ))}
      {management.feedback !== 'none' && (
        <p role="status">{text.feedback[management.feedback]}</p>
      )}
      {management.phase === 'exporting' && (
        <div role="status" className="export-progress">
          <label>
            {text.exporting} <progress value={management.progress} max={1} />
          </label>
          <button type="button" onClick={() => manager.cancel()}>
            {text.cancelExport}
          </button>
        </div>
      )}
      {deleting && (
        <Modal label={text.delete} cancel={() => setDeleting(false)}>
          <p>
            {selected === 1
              ? text.deleteConfirmOne
              : text.deleteConfirm.replace('{count}', String(selected))}
          </p>
          <div className="dialog-actions">
            <button type="button" autoFocus onClick={() => setDeleting(false)}>
              {text.cancel}
            </button>
            <button
              type="button"
              onClick={() => {
                manager.apply({ kind: 'delete' });
                setDeleting(false);
              }}
            >
              {text.delete}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
