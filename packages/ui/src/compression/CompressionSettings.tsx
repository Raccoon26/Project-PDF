import {
  compressionPresets,
  type CompressionOptions,
  type CompressionPreset,
} from '@pdf/pdf-core';
import type { Messages } from '@pdf/i18n';

export function CompressionSettings({
  text,
  options,
  setOptions,
  disabled,
}: {
  text: Messages['compression'];
  options: CompressionOptions;
  setOptions(value: CompressionOptions): void;
  disabled: boolean;
}) {
  const setPreset = (preset: CompressionPreset) =>
    setOptions({
      ...options,
      ...(preset === 'custom' ? {} : compressionPresets[preset]),
      preset,
    });
  return (
    <fieldset className="compression-settings" disabled={disabled}>
      <legend>{text.settings}</legend>
      <label>
        {text.preset}
        <select
          data-control="compression.preset"
          value={options.preset}
          onChange={(e) =>
            setPreset(e.currentTarget.value as CompressionPreset)
          }
        >
          {Object.keys(text.presets).map((key) => (
            <option key={key} value={key}>
              {text.presets[key as CompressionPreset]}
            </option>
          ))}
        </select>
      </label>
      <p className="compression-hint">{text.hints[options.preset]}</p>
      <details open={options.preset === 'custom' || undefined}>
        <summary data-control="compression.advanced">{text.advanced}</summary>
        <div className="compression-inputs">
          {options.preset === 'custom' && (
            <>
              <label>
                {text.dpi}
                <input
                  data-control="compression.dpi"
                  type="number"
                  value={Number.isFinite(options.dpi) ? options.dpi : ''}
                  min={72}
                  max={600}
                  onChange={(e) =>
                    setOptions({
                      ...options,
                      dpi: e.currentTarget.valueAsNumber,
                    })
                  }
                />
              </label>
              <label>
                {text.quality}
                <input
                  data-control="compression.quality"
                  type="number"
                  value={
                    Number.isFinite(options.quality) ? options.quality : ''
                  }
                  min={25}
                  max={100}
                  onChange={(e) =>
                    setOptions({
                      ...options,
                      quality: e.currentTarget.valueAsNumber,
                    })
                  }
                />
              </label>
              <label>
                {text.color}
                <select
                  data-control="compression.color"
                  value={options.color}
                  onChange={(e) =>
                    setOptions({
                      ...options,
                      color:
                        e.currentTarget.value === 'gray' ? 'gray' : 'original',
                    })
                  }
                >
                  <option value="original">{text.originalColor}</option>
                  <option value="gray">{text.gray}</option>
                </select>
              </label>
              <label>
                <input
                  data-control="compression.jpeg"
                  type="checkbox"
                  checked={options.jpeg}
                  onChange={(e) =>
                    setOptions({ ...options, jpeg: e.currentTarget.checked })
                  }
                />
                {text.jpeg}
              </label>
              <label>
                <input
                  data-control="compression.optimize"
                  type="checkbox"
                  checked={options.lossless}
                  onChange={(e) =>
                    setOptions({
                      ...options,
                      lossless: e.currentTarget.checked,
                    })
                  }
                />
                {text.optimize}
              </label>
            </>
          )}
          <label>
            {text.target}
            <input
              data-control="compression.target"
              type="number"
              min={1}
              max={65536}
              step={1}
              value={
                options.targetBytes === undefined ||
                Number.isNaN(options.targetBytes)
                  ? ''
                  : options.targetBytes / 1024
              }
              onChange={(e) =>
                setOptions({
                  ...options,
                  targetBytes:
                    e.currentTarget.value === ''
                      ? undefined
                      : e.currentTarget.valueAsNumber * 1024,
                })
              }
              placeholder={text.optional}
            />
          </label>
          {options.targetBytes !== undefined &&
            options.preset !== 'lossless' && (
              <label>
                {text.minimumQuality}
                <input
                  data-control="compression.min-quality"
                  type="number"
                  min={25}
                  max={100}
                  value={
                    Number.isFinite(options.minimumQuality)
                      ? options.minimumQuality
                      : ''
                  }
                  onChange={(e) =>
                    setOptions({
                      ...options,
                      minimumQuality: e.currentTarget.valueAsNumber,
                    })
                  }
                />
              </label>
            )}
        </div>
      </details>
    </fieldset>
  );
}
