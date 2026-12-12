import { useEffect, useState } from 'react';
import {
  identityMatrix,
  type SavedSignature,
  type SignatureLibrary as Library,
} from '@pdf/pdf-core';
import { completeDecoration, useDecorations } from './decoration-context';
import { GraphicPreview } from './GraphicPreview';
import { InkStrokes } from './InkStrokes';

export function SignatureLibrary() {
  const context = useDecorations();
  return context?.library ? (
    <LocalSignatures adapter={context.library} />
  ) : null;
}
function LocalSignatures({ adapter }: { adapter: Library }) {
  const { signatureText: text, draft, reuse } = useDecorations()!;
  const [entries, setEntries] = useState<readonly SavedSignature[]>([]);
  const [opened, setOpened] = useState(false);
  const [name, setName] = useState('');
  const [renamed, setRenamed] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!opened) return;
    let active = true;
    void adapter.list().then(
      (result) => {
        if (active) setEntries(result);
      },
      () => {
        if (active) setError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [adapter, opened]);
  async function update(operation: () => Promise<void>) {
    setError(false);
    setSaved(false);
    setBusy(true);
    try {
      await operation();
      setEntries(await adapter.list());
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      className="signature-library"
      open={opened}
      onToggle={(event) => setOpened(event.currentTarget.open)}
    >
      <summary>{text.library}</summary>
      <p>{text.libraryNotice}</p>
      {error && <p role="alert">{text.libraryError}</p>}
      {saved && <p role="status">{text.librarySaved}</p>}
      {draft?.signature && (
        <>
          <label>
            {text.label}
            <input
              maxLength={72}
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
            />
          </label>
          <button
            type="button"
            disabled={busy || !name.trim() || !completeDecoration(draft)}
            onClick={() => {
              if (!completeDecoration(draft)) return;
              void update(async () => {
                await adapter.save({
                  id: crypto.randomUUID(),
                  name,
                  mark: draft,
                });
                setName('');
                setSaved(true);
              });
            }}
          >
            {text.remember}
          </button>
        </>
      )}
      {!!entries.length && (
        <ul aria-label={text.library} className="decoration-list">
          {entries.map((entry) => (
            <li key={entry.id}>
              <MarkPreview entry={entry} />
              <bdi>{entry.name}</bdi>
              <button
                type="button"
                disabled={busy || !!draft}
                onClick={() => reuse(entry.mark)}
              >
                {text.reuse}
              </button>
              {renamed === entry.id ? (
                <>
                  <label>
                    {text.label}
                    <input
                      maxLength={72}
                      value={editingName}
                      onChange={(event) =>
                        setEditingName(event.currentTarget.value)
                      }
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busy || !editingName.trim()}
                    onClick={() =>
                      void update(async () => {
                        await adapter.save({ ...entry, name: editingName });
                        setRenamed(null);
                      })
                    }
                  >
                    {text.rename}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setRenamed(entry.id);
                    setEditingName(entry.name);
                  }}
                >
                  {text.rename}
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void update(() => adapter.delete(entry.id))}
              >
                {text.forget}
              </button>
            </li>
          ))}
        </ul>
      )}
      {!!entries.length && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void update(() => adapter.delete())}
        >
          {text.forgetAll}
        </button>
      )}
    </details>
  );
}

function MarkPreview({ entry }: { entry: SavedSignature }) {
  const { mark } = entry;
  if (mark.kind === 'ink')
    return (
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${mark.ink.width} ${mark.ink.height}`}
        width="96"
        height="40"
      >
        <InkStrokes
          strokes={mark.ink.strokes}
          color={mark.ink.color}
          width={mark.ink.penWidth}
        />
      </svg>
    );
  if (mark.kind === 'image')
    return (
      <svg aria-hidden="true" width="96" height="40">
        <GraphicPreview
          object={{
            kind: 'image',
            id: mark.id,
            asset: mark.asset,
            opacity: mark.opacity,
            width: Math.min(96, (40 * mark.asset.width) / mark.asset.height),
            height: 40,
            matrix: identityMatrix,
            aspectLocked: true,
          }}
        />
      </svg>
    );
  if (mark.kind === 'text') return <bdi>{mark.text.slice(0, 48)}</bdi>;
  return null;
}
