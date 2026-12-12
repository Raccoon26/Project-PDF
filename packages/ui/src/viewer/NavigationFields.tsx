import type { Messages } from '@pdf/i18n';
import { useState } from 'react';
import {
  destinationModes,
  labelStyles,
  pageLabel,
  type DestinationMode,
  type LabelStyle,
  type LogicalPage,
  type NamedDestination,
  type NavigationTarget,
  type PageDestination,
  type PageLabelRule,
  type PagePoint,
} from '@pdf/pdf-core';

export type NavigationCopy = Messages['viewer']['navigation'];

export const pageTarget = (pageId: string): PageDestination => ({
  kind: 'page',
  pageId,
  mode: 'Fit',
  values: [],
});

export function PageField({
  pages,
  label,
  value,
  onChange,
}: {
  pages: readonly LogicalPage[];
  label: string;
  value: string;
  onChange: (id: string) => void;
}) {
  const current = pages.findIndex((item) => item.id === value);
  const [input, setInput] = useState<string | null>(null);
  return (
    <label>
      {label}
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={pages.length}
        value={input ?? (current < 0 ? '' : String(current + 1))}
        required
        onBlur={() => setInput(null)}
        onChange={(event) => {
          setInput(event.currentTarget.value);
          const index = event.currentTarget.valueAsNumber - 1;
          if (Number.isInteger(index) && pages[index])
            onChange(pages[index]!.id);
        }}
      />
    </label>
  );
}

export function TargetFields({
  text,
  target,
  pages,
  currentPage,
  names,
  types,
  onChange,
  pageTop,
}: {
  text: NavigationCopy;
  target: NavigationTarget;
  pages: readonly LogicalPage[];
  currentPage: string;
  names: readonly NamedDestination[];
  types: readonly NavigationTarget['kind'][];
  onChange: (target: NavigationTarget) => void;
  pageTop: (id: string) => PagePoint;
}) {
  return (
    <>
      {types.length > 1 && (
        <label>
          {text.target}
          <select
            value={target.kind}
            onChange={(event) => {
              const kind = event.currentTarget.value;
              onChange(
                kind === 'url'
                  ? { kind, url: '' }
                  : kind === 'named'
                    ? { kind, name: names[0]?.name ?? '' }
                    : pageTarget(currentPage),
              );
            }}
          >
            {types.includes('page') && (
              <option value="page">{text.location}</option>
            )}
            {types.includes('named') && (
              <option value="named" disabled={!names.length}>
                {text.named}
              </option>
            )}
            {types.includes('url') && <option value="url">{text.web}</option>}
          </select>
        </label>
      )}
      {target.kind === 'url' && (
        <label>
          {text.url}
          <input
            type="url"
            autoComplete="off"
            spellCheck={false}
            maxLength={4096}
            required
            value={target.url}
            onChange={(event) =>
              onChange({ kind: 'url', url: event.currentTarget.value })
            }
          />
        </label>
      )}
      {target.kind === 'named' && (
        <label>
          {text.named}
          <select
            value={target.name}
            onChange={(event) =>
              onChange({ kind: 'named', name: event.currentTarget.value })
            }
          >
            {!names.some((item) => item.name === target.name) && (
              <option value={target.name}>{text.missing}</option>
            )}
            {names.map((item) => (
              <option value={item.name} key={item.name}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {target.kind === 'page' && (
        <>
          <PageField
            pages={pages}
            label={text.page}
            value={target.pageId}
            onChange={(pageId) => onChange({ ...target, pageId })}
          />
          <label>
            {text.mode}
            <select
              value={target.mode}
              onChange={(event) => {
                const mode = event.currentTarget.value as DestinationMode;
                onChange({
                  ...target,
                  mode,
                  values: Array.from(
                    { length: destinationModes[mode] },
                    () => null,
                  ),
                });
              }}
            >
              <option value="Fit">{text.fit}</option>
              <option value="FitH">{text.width}</option>
              <option value="XYZ">{text.position}</option>
              {(['FitB', 'FitBH', 'FitV', 'FitBV', 'FitR'] as const).includes(
                target.mode as 'FitR',
              ) && <option value={target.mode}>{text.unsupported}</option>}
            </select>
          </label>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...target,
                mode: 'XYZ',
                values: [...pageTop(target.pageId), null],
              })
            }
          >
            {text.top}
          </button>
          {target.mode === 'XYZ' && <span>{text.keep}</span>}
          {target.values.map((value, i) => {
            const label =
              target.mode === 'XYZ'
                ? [text.left, text.topCoord, text.zoom][i]
                : target.mode === 'FitR'
                  ? [text.left, text.y, text.x, text.topCoord][i]
                  : target.mode.endsWith('V')
                    ? text.left
                    : text.topCoord;
            const zoom = target.mode === 'XYZ' && i === 2;
            return (
              <label key={i}>
                {label}
                <input
                  type="number"
                  step="any"
                  value={value === null ? '' : zoom ? value * 100 : value}
                  onChange={(event) => {
                    const number = event.currentTarget.valueAsNumber;
                    onChange({
                      ...target,
                      values: target.values.map((v, j) =>
                        i === j
                          ? Number.isNaN(number)
                            ? null
                            : number / (zoom ? 100 : 1)
                          : v,
                      ),
                    });
                  }}
                />
              </label>
            );
          })}
        </>
      )}
    </>
  );
}

export function LabelFields({
  text,
  value,
  pages,
  onChange,
}: {
  text: NavigationCopy;
  value: PageLabelRule;
  pages: readonly LogicalPage[];
  onChange: (rule: PageLabelRule) => void;
}) {
  return (
    <>
      <PageField
        pages={pages}
        label={text.sectionStart}
        value={value.pageId}
        onChange={(pageId) => onChange({ ...value, pageId })}
      />
      <label>
        {text.style}
        <select
          value={value.style}
          onChange={(event) =>
            onChange({
              ...value,
              style: event.currentTarget.value as LabelStyle,
            })
          }
        >
          {labelStyles.map((style, i) => (
            <option key={style} value={style}>
              {
                [
                  text.decimal,
                  text.romanUpper,
                  text.romanLower,
                  text.alphaUpper,
                  text.alphaLower,
                  text.prefixOnly,
                ][i]
              }
            </option>
          ))}
        </select>
      </label>
      <label>
        {text.prefix}
        <input
          maxLength={512}
          value={value.prefix}
          onChange={(event) =>
            onChange({ ...value, prefix: event.currentTarget.value })
          }
        />
      </label>
      {value.style && (
        <label>
          {text.start}
          <input
            type="number"
            required
            min={1}
            max={20000}
            value={Number.isNaN(value.start) ? '' : value.start}
            onChange={(event) =>
              onChange({ ...value, start: event.currentTarget.valueAsNumber })
            }
          />
        </label>
      )}
      {Number.isSafeInteger(value.start) &&
        value.start > 0 &&
        value.start <= 20000 && (
          <output>
            {text.preview} · {pageLabel(value)}
          </output>
        )}
    </>
  );
}
