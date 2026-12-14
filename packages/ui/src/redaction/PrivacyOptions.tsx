import type { Messages } from '@pdf/i18n';
import {
  sanitizationOptions,
  type RedactionInspection,
  type SanitizationOption,
} from '@pdf/pdf-core';

export function PrivacyOptions({
  text,
  inspection,
  selected,
  change,
  disabled,
}: {
  text: Messages['redaction'];
  inspection: RedactionInspection;
  selected: readonly SanitizationOption[];
  change(options: SanitizationOption[]): void;
  disabled: boolean;
}) {
  return (
    <details className="security-panel">
      <summary data-control="redaction.privacy-panel">{text.inspect}</summary>
      <fieldset>
        <legend>{text.sanitize}</legend>
        {sanitizationOptions.map((option) => (
          <label key={option} className="security-option">
            <input
              type="checkbox"
              data-control={`redaction.sanitize-${option}`}
              checked={selected.includes(option)}
              disabled={disabled || !inspection.categories.includes(option)}
              onChange={(event) =>
                change(
                  event.currentTarget.checked
                    ? [...selected, option]
                    : selected.filter((entry) => entry !== option),
                )
              }
            />
            {text.options[option]}
          </label>
        ))}
      </fieldset>
      {(['layers', 'tags', 'revisions'] as const)
        .filter((category) => inspection.categories.includes(category))
        .map((category) => (
          <p key={category}>
            {text.detected} ·{' '}
            {category === 'revisions' ? text.retired : text.options[category]}
          </p>
        ))}
      {!inspection.categories.length && <p>{text.undetected}</p>}
    </details>
  );
}
