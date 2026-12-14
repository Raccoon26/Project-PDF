import { useCallback, useEffect, useRef, useState } from 'react';
import type { JobContext } from '@pdf/core';
import type { Messages } from '@pdf/i18n';
import {
  DocumentSecurityError,
  MutationError,
  metadataFields,
  pdfPassword,
  standardPdfPermissions,
  type DocumentProperties,
  type DocumentSecurityChange,
  type DocumentSecurityEngine,
  type MetadataField,
  type PdfDocumentSource,
  type PdfPermissions,
} from '@pdf/pdf-core';
import type { RegisterGuard } from '../composition/runtime';
import { devicePolicy } from '../conversion/job';
import { Modal } from '../viewer/Modal';
import type { ViewerRuntime } from '../viewer/Viewer';
import { SecurityProperties } from './SecurityProperties';

const editablePermissions = [
  'extract',
  'annotate',
  'form',
  'assemble',
  'modifyOther',
] as const;
type Changes = Partial<Record<MetadataField, string | null>>;
type Confirmation = { label: string; act: () => void };

export function SecurityWorkspace({
  runtime,
  allText,
  locale,
  interactive,
  registerGuard,
}: {
  runtime: ViewerRuntime;
  allText: Messages;
  locale: string;
  interactive: boolean;
  registerGuard: RegisterGuard;
}) {
  const text = allText.security;
  const [source, setSource] = useState<PdfDocumentSource>();
  const [properties, setProperties] = useState<DocumentProperties>();
  const [mode, setMode] = useState<'passwords' | 'metadata'>('passwords');
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [show, setShow] = useState(false);
  const [permission, setPermission] = useState(standardPdfPermissions);
  const [clearXmp, setClearXmp] = useState(false);
  const [allowEmptyUser, setAllowEmptyUser] = useState(false);
  const [changes, setChanges] = useState<Changes>({});
  const [removeCustomInfo, setRemoveCustomInfo] = useState(false);
  const [passwordDraft, setPasswordDraft] = useState(false);
  const [confirm, setConfirm] = useState<Confirmation>();
  const owned = useRef<PdfDocumentSource | undefined>(undefined);
  const engine = useRef<Promise<DocumentSecurityEngine> | undefined>(undefined);
  const job = useRef<AbortController | undefined>(undefined);
  const alive = useRef(false);
  const nativePicker = useRef(false);
  const bypassLeave = useRef(false);
  const file = useRef<HTMLInputElement>(null);
  const existing = useRef<HTMLInputElement>(null);
  const user = useRef<HTMLInputElement>(null);
  const userRepeat = useRef<HTMLInputElement>(null);
  const owner = useRef<HTMLInputElement>(null);
  const ownerRepeat = useRef<HTMLInputElement>(null);
  const dirty =
    !!Object.keys(changes).length ||
    removeCustomInfo ||
    passwordDraft ||
    (!!properties &&
      (clearXmp === (properties.encryption?.encryptMetadata ?? true) ||
        allowEmptyUser ||
        Object.entries(
          properties.encryption?.permissions ?? standardPdfPermissions,
        ).some(
          ([key, value]) => permission[key as keyof PdfPermissions] !== value,
        )));
  const canWrite =
    !!properties &&
    !properties.protection &&
    (!properties.encryption || properties.encryption.authorization === 'owner');

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      job.current?.abort();
      void owned.current?.close().catch(() => {});
    };
  }, []);
  const confirmLeave = useCallback(
    (act: () => void) => {
      if (job.current || dirty) setConfirm({ label: text.discard, act });
      else act();
    },
    [dirty, text.discard],
  );
  useEffect(() => registerGuard(confirmLeave), [registerGuard, confirmLeave]);
  useEffect(() => {
    if (locked && !busy) existing.current?.focus();
  }, [busy, locked]);
  useEffect(() => {
    if (!runtime.listenClose) {
      const protect = (event: BeforeUnloadEvent) => {
        if (bypassLeave.current || (!job.current && !dirty)) return;
        event.preventDefault();
        event.returnValue = '';
      };
      window.addEventListener('beforeunload', protect);
      return () => window.removeEventListener('beforeunload', protect);
    }
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void runtime
      .listenClose(confirmLeave)
      .then((stop) => {
        if (disposed) stop();
        else unlisten = stop;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [runtime, confirmLeave, dirty]);

  async function perform(
    input: PdfDocumentSource,
    action: (
      worker: DocumentSecurityEngine,
      context: JobContext,
    ) => Promise<void>,
  ) {
    if (job.current) return;
    const controller = new AbortController();
    job.current = controller;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const worker = await (engine.current ??=
        runtime.createDocumentSecurityEngine!().catch(() => {
          engine.current = undefined;
          throw new DocumentSecurityError('engine-unavailable');
        }));
      await action(worker, {
        signal: controller.signal,
        budget: devicePolicy(input.sizeBytes),
      });
    } catch (failure) {
      if (!alive.current) return;
      if (failure instanceof DocumentSecurityError) {
        if (
          failure.code === 'password-required' ||
          failure.code === 'wrong-password'
        )
          setLocked(true);
        setError(text.errors[failure.code]);
      } else if (failure instanceof MutationError)
        setError(allText.viewer.management.errors[failure.code]);
      else setError(text.errors['invalid-output']);
    } finally {
      job.current = undefined;
      if (alive.current) setBusy(false);
    }
  }

  function clearInputs() {
    for (const ref of [existing, user, userRepeat, owner, ownerRepeat])
      if (ref.current) ref.current.value = '';
    setShow(false);
    setPasswordDraft(false);
  }
  function reset() {
    setChanges({});
    setRemoveCustomInfo(false);
    setPermission(
      properties?.encryption?.permissions ?? standardPdfPermissions,
    );
    setClearXmp(properties?.encryption?.encryptMetadata === false);
    setAllowEmptyUser(false);
    clearInputs();
  }
  async function inspect(
    input: PdfDocumentSource,
    password?: Uint8Array<ArrayBuffer>,
  ) {
    try {
      await perform(input, async (worker, context) => {
        const result = await worker.inspect(input, password, context);
        if (context.signal.aborted || !alive.current) return;
        setProperties(result);
        setLocked(false);
        setPermission(result.encryption?.permissions ?? standardPdfPermissions);
        setClearXmp(result.encryption?.encryptMetadata === false);
      });
    } finally {
      password?.fill(0);
    }
  }
  function open(input: PdfDocumentSource) {
    if (!alive.current || job.current) {
      void input.close().catch(() => {});
      return;
    }
    void owned.current?.close().catch(() => {});
    owned.current = input;
    setSource(input);
    setProperties(undefined);
    setPermission(standardPdfPermissions);
    setClearXmp(false);
    setAllowEmptyUser(false);
    setChanges({});
    setRemoveCustomInfo(false);
    setLocked(false);
    clearInputs();
    void inspect(input);
  }
  function choose() {
    if (!runtime.choose) {
      file.current?.click();
      return;
    }
    if (nativePicker.current) return;
    nativePicker.current = true;
    void runtime
      .choose(text.open)
      .then((input) => {
        if (input) open(input);
      })
      .catch(() => {
        if (alive.current) setError(text.errors['invalid-pdf']);
      })
      .finally(() => {
        nativePicker.current = false;
      });
  }
  function authenticate() {
    if (!source || !existing.current) return;
    try {
      const password = pdfPassword(existing.current.value);
      clearInputs();
      void inspect(source, password);
    } catch {
      setError(text.errors['invalid-password']);
    }
  }
  function save(kind: 'encrypt' | 'decrypt' | 'metadata' | 'clear') {
    if (!source || !canWrite || job.current) return;
    const current = existing.current?.value ?? '';
    const opening = allowEmptyUser ? '' : (user.current?.value ?? '');
    const managing = owner.current?.value ?? '';
    if (properties?.encryption && !current) {
      setError(text.errors['owner-required']);
      existing.current?.focus();
      return;
    }
    if (
      kind === 'encrypt' &&
      ((!allowEmptyUser && opening !== userRepeat.current?.value) ||
        managing !== ownerRepeat.current?.value)
    ) {
      setError(text.mismatch);
      return;
    }
    const secrets: Uint8Array[] = [];
    const clearSecrets = () => {
      for (const bytes of secrets) bytes.fill(0);
    };
    const secret = (value: string) => {
      const bytes = pdfPassword(value);
      secrets.push(bytes);
      return bytes;
    };
    let password: Uint8Array<ArrayBuffer> | undefined;
    let change: DocumentSecurityChange;
    try {
      password = properties?.encryption ? secret(current) : undefined;
      change =
        kind === 'encrypt'
          ? {
              kind,
              user: secret(opening),
              owner: secret(managing),
              allowEmptyUser,
              permissions: permission,
              encryptMetadata: !clearXmp,
            }
          : kind === 'decrypt'
            ? { kind }
            : {
                kind: 'metadata',
                metadata:
                  kind === 'clear'
                    ? { kind: 'clear-document-metadata' }
                    : { kind: 'fields', values: changes, removeCustomInfo },
              };
    } catch {
      clearSecrets();
      setError(text.errors['invalid-password']);
      return;
    }
    clearInputs();
    void perform(source, async (worker, context) => {
      let output: Uint8Array<ArrayBuffer> | undefined;
      try {
        output = await worker.save(source, password, change, context);
        clearSecrets();
        const stem = source.name.replace(/\.pdf$/iu, '').replace(
          // eslint-disable-next-line no-control-regex -- Windows excludes ASCII control characters in filenames.
          /[<>:"/\\|?*\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/gu,
          '-',
        );
        await runtime.saveTarget.save(
          output,
          `PDFNeko-${[...stem].slice(0, 48).join('')}.pdf`,
          text.save,
          context,
        );
        if (alive.current && !context.signal.aborted) {
          reset();
          setNotice(text.saved);
        }
      } finally {
        output?.fill(0);
      }
    }).finally(clearSecrets);
  }

  const passwordInput = (
    id: string,
    label: string,
    ref: typeof existing,
    disabled = false,
  ) => (
    <label className="security-label">
      {label}
      <input
        ref={ref}
        data-control={`security.${id}`}
        type={show ? 'text' : 'password'}
        disabled={disabled}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={127}
        onChange={() => setPasswordDraft(true)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.keyCode === 229) return;
          if (event.key === 'Escape' && show) setShow(false);
          if (
            event.key === 'Enter' &&
            ref === existing &&
            (locked || !canWrite)
          ) {
            event.preventDefault();
            authenticate();
          }
        }}
      />
    </label>
  );
  const replace = () => {
    if (dirty) setConfirm({ label: text.discard, act: choose });
    else choose();
  };
  return (
    <section
      className="security-workspace"
      aria-label={text.title}
      aria-busy={busy}
    >
      <section className="security-panel">
        <h2>{text.title}</h2>
        <button
          className="primary-action"
          type="button"
          data-control="security.open"
          onClick={replace}
          disabled={!interactive || busy}
        >
          {text.open}
        </button>
        {runtime.fromFile && (
          <input
            ref={file}
            type="file"
            accept="application/pdf,.pdf"
            aria-label={text.open}
            data-control="security.file"
            hidden
            disabled={!interactive || busy}
            onChange={(event) => {
              const selected = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (selected) open(runtime.fromFile!(selected));
            }}
          />
        )}
        {source && (
          <p className="document-name">
            <bdi>{source.name}</bdi>
          </p>
        )}
        {properties && source && (
          <SecurityProperties
            properties={properties}
            source={source}
            text={text}
            locale={locale}
          />
        )}
      </section>
      {source && (
        <section className="security-panel">
          {busy && (
            <div className="security-actions">
              <p role="status">{text.working}</p>
              <button
                type="button"
                data-control="security.cancel"
                onClick={() => job.current?.abort()}
              >
                {text.cancel}
              </button>
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          {notice && <p role="status">{notice}</p>}
          <fieldset disabled={busy}>
            {(locked || properties?.encryption) && (
              <div className="security-actions">
                {passwordInput('current', text.current, existing)}
                {(!canWrite || locked) && (
                  <button
                    type="button"
                    data-control="security.authenticate"
                    onClick={authenticate}
                  >
                    {text.authenticate}
                  </button>
                )}
              </div>
            )}
            {(locked ||
              properties?.encryption ||
              (canWrite && mode === 'passwords')) && (
              <button
                type="button"
                data-control="security.reveal"
                aria-pressed={show}
                onClick={() => setShow(!show)}
              >
                {show ? text.hide : text.show}
              </button>
            )}
            {properties?.protection && (
              <p>
                {allText.viewer.management.capabilities[properties.protection]}
              </p>
            )}
            {properties?.encryption?.authorization === 'user' &&
              !properties.protection && <p>{text.errors['owner-required']}</p>}
            {canWrite && properties && (
              <>
                <div
                  className="security-actions"
                  role="group"
                  aria-label={text.title}
                >
                  <button
                    type="button"
                    data-control="security.passwords"
                    aria-pressed={mode === 'passwords'}
                    onClick={() => {
                      setMode('passwords');
                      clearInputs();
                    }}
                  >
                    {text.passwords}
                  </button>
                  <button
                    type="button"
                    data-control="security.metadata"
                    aria-pressed={mode === 'metadata'}
                    onClick={() => {
                      setMode('metadata');
                      clearInputs();
                    }}
                  >
                    {text.metadata}
                  </button>
                </div>
                {mode === 'passwords' ? (
                  <>
                    <p>
                      {text.aes256} · {text.passwordHint}
                    </p>
                    <div className="security-inputs">
                      {passwordInput('user', text.user, user, allowEmptyUser)}
                      {passwordInput(
                        'repeat-user',
                        text.repeatUser,
                        userRepeat,
                        allowEmptyUser,
                      )}
                      {passwordInput('owner', text.owner, owner)}
                      {passwordInput(
                        'repeat-owner',
                        text.repeatOwner,
                        ownerRepeat,
                      )}
                    </div>
                    <label className="security-option">
                      <input
                        type="checkbox"
                        data-control="security.empty-user"
                        checked={allowEmptyUser}
                        onChange={(event) =>
                          setAllowEmptyUser(event.target.checked)
                        }
                      />
                      {text.allowEmpty}
                    </label>
                    <details>
                      <summary data-control="security.permissions">
                        {text.permissions}
                      </summary>
                      <p>{text.permissionHint}</p>
                      <label className="security-label">
                        {text.print}
                        <select
                          data-control="security.permission-print"
                          value={permission.print}
                          onChange={(event) =>
                            setPermission({
                              ...permission,
                              print: event.target
                                .value as PdfPermissions['print'],
                            })
                          }
                        >
                          {(['none', 'low', 'full'] as const).map((value) => (
                            <option key={value} value={value}>
                              {text.printLevels[value]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="security-inputs">
                        {editablePermissions.map((key) => (
                          <label key={key} className="security-option">
                            <input
                              type="checkbox"
                              data-control={`security.permission-${key}`}
                              checked={permission[key]}
                              onChange={(event) =>
                                setPermission({
                                  ...permission,
                                  [key]: event.target.checked,
                                })
                              }
                            />
                            {text.permissionLabels[key]}
                          </label>
                        ))}
                      </div>
                      <label className="security-option">
                        <input
                          type="checkbox"
                          data-control="security.clear-xmp"
                          checked={clearXmp}
                          onChange={(event) =>
                            setClearXmp(event.target.checked)
                          }
                        />
                        {text.clearXmp}
                      </label>
                    </details>
                    <div className="security-actions">
                      <button
                        className="primary-action"
                        type="button"
                        data-control="security.encrypt"
                        onClick={() => save('encrypt')}
                      >
                        {properties.encryption ? text.change : text.encrypt}
                      </button>
                      {!!properties.encryption && (
                        <button
                          type="button"
                          data-control="security.decrypt"
                          onClick={() =>
                            setConfirm({
                              label: text.confirmDecrypt,
                              act: () => save('decrypt'),
                            })
                          }
                        >
                          {text.decrypt}
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <p>{text.metadataHint}</p>
                    {!properties.metadataReadable && (
                      <p>{text.xmpUnreadable}</p>
                    )}
                    <div className="security-inputs">
                      {metadataFields.map((field) => (
                        <label key={field} className="security-label">
                          {text.fields[field]}
                          <input
                            data-control={`security.metadata-${field}`}
                            maxLength={4096}
                            dir="auto"
                            disabled={!properties.metadataReadable}
                            value={
                              Object.hasOwn(changes, field)
                                ? (changes[field] ?? '')
                                : (properties.metadata[field] ?? '')
                            }
                            onChange={(event) => {
                              const value = event.target.value;
                              setChanges((draft) => ({
                                ...draft,
                                [field]: value || null,
                              }));
                            }}
                          />
                        </label>
                      ))}
                    </div>
                    <p>{text.dateHint}</p>
                    {properties.customInfoKeys.length > 0 && (
                      <label className="security-option">
                        <input
                          type="checkbox"
                          data-control="security.clear-custom"
                          checked={removeCustomInfo}
                          onChange={(event) =>
                            setRemoveCustomInfo(event.target.checked)
                          }
                        />
                        {text.clearCustom}
                      </label>
                    )}
                    <div className="security-actions">
                      <button
                        className="primary-action"
                        data-control="security.save-metadata"
                        type="button"
                        disabled={
                          !properties.metadataReadable ||
                          (!Object.keys(changes).length && !removeCustomInfo)
                        }
                        onClick={() => save('metadata')}
                      >
                        {text.save}
                      </button>
                      <button
                        data-control="security.reset"
                        type="button"
                        disabled={!dirty}
                        onClick={reset}
                      >
                        {text.reset}
                      </button>
                      <button
                        data-control="security.clear-all"
                        type="button"
                        onClick={() =>
                          setConfirm({
                            label: text.confirmClear,
                            act: () => save('clear'),
                          })
                        }
                      >
                        {text.clearAll}
                      </button>
                    </div>
                  </>
                )}
              </>
            )}
          </fieldset>
        </section>
      )}
      {confirm && (
        <Modal label={confirm.label} cancel={() => setConfirm(undefined)}>
          <p>{confirm.label}</p>
          <div className="dialog-actions">
            <button
              type="button"
              data-control="security.confirm-cancel"
              onClick={() => setConfirm(undefined)}
            >
              {text.cancel}
            </button>
            <button
              type="button"
              data-control="security.confirm-apply"
              onClick={() => {
                const action = confirm.act;
                setConfirm(undefined);
                if (confirm.label === text.discard) {
                  bypassLeave.current = true;
                  job.current?.abort();
                }
                action();
                queueMicrotask(() => {
                  bypassLeave.current = false;
                });
              }}
            >
              {text.continue}
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
