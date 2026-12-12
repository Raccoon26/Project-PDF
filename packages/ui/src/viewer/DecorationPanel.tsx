import type { FormEvent, ReactNode } from 'react';
import type {
  Decoration,
  DecorationAlignment,
  DecorationPosition,
  DecorationScope,
  TextStyle,
} from '@pdf/pdf-core';
import {
  initialScope,
  useDecorations,
  type Copy,
  type Draft,
} from './decoration-context';

const kinds = ['text', 'image', 'number', 'running'] as const;
const alignments = ['left', 'center', 'right'] as const;
const rows = ['top', 'middle', 'bottom'] as const;
function Select<T extends string>({
  label,
  value,
  choices,
  onChange,
}: {
  label: string;
  value: T;
  choices: readonly (readonly [T, string])[];
  onChange(value: T): void;
}) {
  return (
    <label>
      {label}
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value as T)}
      >
        {choices.map(([key, title]) => (
          <option key={key} value={key}>
            {title}
          </option>
        ))}
      </select>
    </label>
  );
}
function NumberField({
  label,
  value,
  min,
  max,
  step = 'any',
  change,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number | 'any';
  change(value: number): void;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        required
        value={Number.isFinite(value) ? value : ''}
        onChange={(event) => change(event.currentTarget.valueAsNumber)}
      />
    </label>
  );
}
function Check({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange(value: boolean): void;
}) {
  return (
    <label className="decoration-check">
      <input
        type="checkbox"
        checked={value}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
      {label}
    </label>
  );
}
type Context = NonNullable<ReturnType<typeof useDecorations>>;

export function DecorationToggle() {
  const ctx = useDecorations();
  return ctx ? (
    <button
      type="button"
      aria-expanded={ctx.open}
      disabled={!ctx.open && !ctx.ready}
      onClick={ctx.toggle}
    >
      {ctx.text.tool}
    </button>
  ) : null;
}
export function DecorationPanel() {
  const ctx = useDecorations();
  if (!ctx?.open) return null;
  const { text, draft } = ctx;
  return (
    <aside className="decoration-tools" aria-label={text.tool}>
      <div className="navigation-tabs">
        <button type="button" aria-label={text.close} onClick={ctx.toggle}>
          ×
        </button>
        <Check
          label={text.screen}
          value={ctx.preview}
          onChange={ctx.setPreview}
        />
      </div>
      <label>
        {text.previewPage}
        <input
          key={ctx.current}
          type="number"
          min={1}
          max={ctx.edit.pages.length}
          defaultValue={ctx.current}
          onBlur={(event) => {
            const page = event.currentTarget.valueAsNumber;
            if (
              Number.isInteger(page) &&
              page >= 1 &&
              page <= ctx.edit.pages.length
            )
              ctx.controller.navigate(page);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing)
              event.currentTarget.blur();
          }}
        />
      </label>
      <span>
        {text.physical} {ctx.current}
        {ctx.labels[ctx.current - 1] !== undefined && (
          <>
            {' '}
            · {text.label} <bdi>{ctx.labels[ctx.current - 1]}</bdi>
          </>
        )}
      </span>
      {ctx.error && <p role="alert">{ctx.error}</p>}
      {ctx.foreign > 0 && (
        <p>
          {text.external} · {ctx.foreign}
        </p>
      )}
      {draft ? (
        <DraftForm ctx={ctx} draft={draft} />
      ) : (
        <>
          <Select
            label={text.tool}
            value={ctx.addKind}
            choices={kinds.map((kind) => [kind, text[kind]])}
            onChange={ctx.setKind}
          />
          <button type="button" disabled={!ctx.ready} onClick={ctx.add}>
            {text.add}
          </button>
        </>
      )}
      {!draft && ctx.edit.decorations.length > 0 && (
        <>
          <ul aria-label={text.existing} className="decoration-list">
            {ctx.edit.decorations.map((group) => (
              <li key={group.id} className="navigation-row">
                <span>
                  {text[group.kind]} · {group.pageIds.length}
                </span>
                {group.kind === 'text' && <bdi>{group.text.slice(0, 48)}</bdi>}
                <button
                  type="button"
                  disabled={!ctx.ready}
                  onClick={() => ctx.editGroup(group)}
                >
                  {text.edit}
                </button>
                <button
                  type="button"
                  disabled={!ctx.ready}
                  onClick={() => ctx.editGroup(group, true)}
                >
                  {text.duplicate}
                </button>
                <button
                  type="button"
                  disabled={!ctx.ready}
                  onClick={() => ctx.remove(group.id)}
                >
                  {text.remove}
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            disabled={!ctx.ready}
            onClick={() => ctx.remove()}
          >
            {text.clear}
          </button>
        </>
      )}
    </aside>
  );
}

function DraftForm({ ctx, draft }: { ctx: Context; draft: Draft }) {
  const { text, setDraft } = ctx;
  const position = draft.position;
  const changePosition = (patch: Partial<DecorationPosition>) =>
    setDraft({ ...draft, position: { ...position, ...patch } });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    ctx.apply();
  }
  return (
    <form
      aria-label={text[draft.kind]}
      className="navigation-form"
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
          event.preventDefault();
          event.stopPropagation();
          ctx.cancel();
        }
      }}
    >
      <fieldset className="decoration-fields" disabled={ctx.busy || !ctx.ready}>
        {draft.kind === 'image' ? (
          <ImageFields ctx={ctx} />
        ) : (
          <TextFields draft={draft} text={text} change={setDraft} />
        )}
        <fieldset className="decoration-fields">
          <legend>{text.position}</legend>
          {draft.kind === 'running' ? (
            <Check
              label={text.mirrorEven}
              value={draft.mirrorEven ?? false}
              onChange={(mirrorEven) => setDraft({ ...draft, mirrorEven })}
            />
          ) : (
            <>
              <Select
                label={text.left + ' / ' + text.right}
                value={position.horizontal}
                choices={alignments.map((value) => [value, text[value]])}
                onChange={(horizontal) => changePosition({ horizontal })}
              />
              <Select
                label={text.top + ' / ' + text.bottom}
                value={position.vertical}
                choices={rows.map((value) => [value, text[value]])}
                onChange={(vertical) => changePosition({ vertical })}
              />
            </>
          )}
          {draft.kind === 'number' && (
            <Select
              label={text.evenPosition}
              value={draft.evenHorizontal ?? 'same'}
              choices={
                [
                  ['same', text.same],
                  ...alignments.map((value) => [value, text[value]] as const),
                ] as const
              }
              onChange={(value) => {
                if (value === 'same') {
                  const next = { ...draft };
                  delete next.evenHorizontal;
                  setDraft(next);
                } else
                  setDraft({
                    ...draft,
                    evenHorizontal: value as DecorationAlignment,
                  });
              }}
            />
          )}
          <Select
            label={text.units}
            value={position.units}
            choices={
              [
                ['points', text.points],
                ['percent', text.percent],
              ] as const
            }
            onChange={(units) => changePosition({ units })}
          />
          <div className="navigation-coordinates">
            <NumberField
              label={text.x}
              value={position.x}
              min={-14400}
              max={14400}
              change={(x) => changePosition({ x })}
            />
            <NumberField
              label={text.y}
              value={position.y}
              min={-14400}
              max={14400}
              change={(y) => changePosition({ y })}
            />
            <NumberField
              label={text.margin}
              value={position.margin}
              min={0}
              max={14400}
              change={(margin) => changePosition({ margin })}
            />
            <NumberField
              label={text.angle}
              value={draft.angle}
              min={-360}
              max={360}
              change={(angle) => setDraft({ ...draft, angle })}
            />
          </div>
        </fieldset>
        <NumberField
          label={text.opacity}
          value={draft.opacity * 100}
          min={0}
          max={100}
          change={(opacity) => setDraft({ ...draft, opacity: opacity / 100 })}
        />
        {'width' in draft && (
          <NumberField
            label={text.width}
            value={draft.width}
            min={1}
            max={100}
            change={(width) => setDraft({ ...draft, width })}
          />
        )}
        <Select
          label={text.layer}
          value={draft.layer}
          choices={
            [
              ['foreground', text.foreground],
              ['background', text.background],
            ] as const
          }
          onChange={(layer) => setDraft({ ...draft, layer })}
        />
        {draft.layer === 'background' && <span>{text.backgroundHint}</span>}
        {(draft.kind === 'text' || draft.kind === 'image') && (
          <>
            <Check
              label={text.repeat}
              value={!!draft.repeat}
              onChange={(enabled) => {
                if (enabled) setDraft({ ...draft, repeat: { x: 220, y: 160 } });
                else {
                  const next = { ...draft };
                  delete next.repeat;
                  setDraft(next);
                }
              }}
            />
            {draft.repeat && (
              <div className="navigation-coordinates">
                <NumberField
                  label={text.stepX}
                  value={draft.repeat.x}
                  min={8}
                  max={14400}
                  change={(x) =>
                    setDraft({ ...draft, repeat: { x, y: draft.repeat!.y } })
                  }
                />
                <NumberField
                  label={text.stepY}
                  value={draft.repeat.y}
                  min={8}
                  max={14400}
                  change={(y) =>
                    setDraft({ ...draft, repeat: { y, x: draft.repeat!.x } })
                  }
                />
              </div>
            )}
          </>
        )}
        <ScopeFields ctx={ctx} />
      </fieldset>
      <output>
        {text.targets} · {ctx.targets.length}
      </output>
      <div className="navigation-tabs">
        <button
          type="submit"
          disabled={ctx.busy || !ctx.ready || !ctx.targets.length}
        >
          {text.apply}
        </button>
        <button type="button" onClick={ctx.cancel}>
          {text.cancel}
        </button>
      </div>
    </form>
  );
}
function ImageFields({ ctx }: { ctx: Context }) {
  return (
    <div
      className="decoration-image-drop"
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes('Files')) event.preventDefault();
      }}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        const files = event.dataTransfer.files;
        if (files.length === 1) void ctx.importImage(files[0]!);
        else ctx.rejectImage();
      }}
    >
      {ctx.chooseImages ? (
        <button type="button" onClick={() => void ctx.chooseImage()}>
          {ctx.text.pick}
        </button>
      ) : (
        <label>
          {ctx.text.pick}
          <input
            type="file"
            accept=".png,.jpeg,.jpg,.webp,image/png,image/jpeg,image/webp"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) void ctx.importImage(file);
            }}
          />
        </label>
      )}
      <span>{ctx.text.drop}</span>
      {ctx.busy && <span role="status">{ctx.text.preparing}</span>}
    </div>
  );
}
function ScopeFields({ ctx }: { ctx: Context }) {
  const { text, scope, setScope } = ctx;
  if (!scope)
    return (
      <button type="button" onClick={() => setScope(initialScope)}>
        {text.scope}
      </button>
    );
  const change = (update: Partial<DecorationScope>) =>
    setScope({ ...scope, ...update });
  return (
    <fieldset className="decoration-fields">
      <legend>{text.scope}</legend>
      <Select
        label={text.scope}
        value={scope.range}
        choices={(['all', 'current', 'selected', 'custom'] as const).map(
          (key) => [key, text[key]],
        )}
        onChange={(range) => change({ range })}
      />
      {scope.range === 'custom' && (
        <label>
          {text.range}
          <input
            required
            placeholder="1-5, 8, 12-20"
            value={scope.expression}
            maxLength={20000}
            onChange={(event) =>
              change({ expression: event.currentTarget.value })
            }
          />
        </label>
      )}
      <Select
        label={text.parity}
        value={scope.parity}
        choices={(['all', 'odd', 'even'] as const).map((key) => [
          key,
          text[key],
        ])}
        onChange={(parity) => change({ parity })}
      />
      <Check
        label={text.first}
        value={scope.excludeFirst}
        onChange={(excludeFirst) => change({ excludeFirst })}
      />
      <Check
        label={text.last}
        value={scope.excludeLast}
        onChange={(excludeLast) => change({ excludeLast })}
      />
    </fieldset>
  );
}
function TextFields({
  draft,
  text,
  change,
}: {
  draft: Exclude<Decoration, { kind: 'image' }>;
  text: Copy;
  change(value: Draft): void;
}) {
  const style = draft.style;
  const setStyle = (patch: Partial<TextStyle>) =>
    change({ ...draft, style: { ...style, ...patch } });
  const fields = (
    keys: readonly string[],
    values: readonly string[],
    onValue: (value: string, i: number) => void,
  ): ReactNode =>
    keys.map((label, i) => (
      <label key={label}>
        {label}
        <textarea
          rows={2}
          maxLength={512}
          value={values[i] ?? ''}
          onChange={(event) => onValue(event.currentTarget.value, i)}
        />
      </label>
    ));
  return (
    <>
      {draft.kind === 'text' && (
        <label>
          {text.input}
          <textarea
            rows={3}
            required
            maxLength={512}
            value={draft.text}
            onChange={(event) =>
              change({ ...draft, text: event.currentTarget.value })
            }
          />
        </label>
      )}
      {draft.kind === 'number' && (
        <>
          <label>
            {text.template}
            <input
              required
              maxLength={512}
              value={draft.template}
              list={`formats-${draft.id}`}
              onChange={(event) =>
                change({ ...draft, template: event.currentTarget.value })
              }
            />
          </label>
          <datalist id={`formats-${draft.id}`}>
            {[
              '{page}',
              '{page} / {total}',
              'Page {page}',
              'Page {page} of {total}',
              '- {page} -',
            ].map((value) => (
              <option key={value} value={value} />
            ))}
          </datalist>
          <Select
            label={text.counter}
            value={draft.counter}
            choices={
              [
                ['physical', text.physical],
                ['selection', text.sequence],
                ['label', text.label],
              ] as const
            }
            onChange={(counter) => change({ ...draft, counter })}
          />
          <Select
            label={text.digits}
            value={draft.numberStyle}
            choices={
              [
                ['D', text.decimal],
                ['r', text.roman],
                ['R', text.romanCaps],
              ] as const
            }
            onChange={(numberStyle) => change({ ...draft, numberStyle })}
          />
          <NumberField
            label={text.start}
            value={draft.start}
            min={1}
            max={20000}
            step={1}
            change={(start) => change({ ...draft, start })}
          />
        </>
      )}
      {draft.kind === 'running' && (
        <>
          {fields(
            [
              text.headLeft,
              text.headCenter,
              text.headRight,
              text.footLeft,
              text.footCenter,
              text.footRight,
            ],
            draft.fields,
            (value, i) => {
              const fields = [...draft.fields];
              fields[i] = value;
              change({
                ...draft,
                fields: fields as unknown as typeof draft.fields,
              });
            },
          )}
          {(['date', 'title', 'author'] as const).map((key) => (
            <label key={key}>
              {text[key]}
              <input
                type={key === 'date' ? 'date' : 'text'}
                maxLength={512}
                value={draft[key]}
                onChange={(event) =>
                  change({ ...draft, [key]: event.currentTarget.value })
                }
              />
            </label>
          ))}
          <Check
            label={text.rule}
            value={draft.line}
            onChange={(line) => change({ ...draft, line })}
          />
        </>
      )}
      {draft.kind !== 'text' && <small>{text.tokens}</small>}
      <Select
        label={text.font}
        value={style.font}
        choices={
          [
            ['noto-sans', text.noto],
            ['liberation-serif', text.serif],
          ] as const
        }
        onChange={(font) => setStyle({ font })}
      />
      <div className="navigation-coordinates">
        <NumberField
          label={text.size}
          value={style.size}
          min={4}
          max={288}
          change={(size) => setStyle({ size })}
        />
        <NumberField
          label={text.spacing}
          value={style.lineHeight}
          min={1}
          max={3}
          step={0.1}
          change={(lineHeight) => setStyle({ lineHeight })}
        />
      </div>
      <label>
        {text.color}
        <input
          type="color"
          value={style.color}
          onChange={(event) => setStyle({ color: event.currentTarget.value })}
        />
      </label>
      <Check
        label={text.bold}
        value={style.bold}
        onChange={(bold) => setStyle({ bold })}
      />
      <Check
        label={text.italic}
        value={style.italic}
        onChange={(italic) => setStyle({ italic })}
      />
      {draft.kind !== 'running' && (
        <Select
          label={text.align}
          value={style.align}
          choices={alignments.map((value) => [value, text[value]])}
          onChange={(align) => setStyle({ align })}
        />
      )}
    </>
  );
}
