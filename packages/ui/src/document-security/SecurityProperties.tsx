import type { Messages } from '@pdf/i18n';
import {
  metadataFields,
  type DocumentProperties,
  type PdfDocumentSource,
} from '@pdf/pdf-core';

export function SecurityProperties({
  properties,
  source,
  text,
  locale,
}: {
  properties: DocumentProperties;
  source: PdfDocumentSource;
  text: Messages['security'];
  locale: string;
}) {
  const { encryption } = properties;
  const number = new Intl.NumberFormat(locale);
  const boolean = (value: boolean) => (value ? text.yes : text.no);
  const rows = (entries: readonly (readonly [string, string])[]) => (
    <dl className="security-properties">
      {entries.map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd dir="auto">{value || '—'}</dd>
        </div>
      ))}
    </dl>
  );
  return (
    <>
      {rows([
        [text.size, `${number.format(source.sizeBytes)} ${text.bytes}`],
        [text.pages, number.format(properties.pages)],
        [text.fields.title, properties.metadata.title ?? ''],
        [text.fields.author, properties.metadata.author ?? ''],
        [text.encryption, encryption ? text[encryption.algorithm] : text.no],
        ...(encryption
          ? [[text.role, text.roles[encryption.authorization]] as const]
          : []),
      ])}
      <details>
        <summary data-control="security.advanced">{text.advanced}</summary>
        {rows([
          [text.version, properties.version],
          [text.signed, boolean(properties.signed)],
          [text.signatureFields, boolean(properties.signatureFields)],
          [text.forms, boolean(properties.forms)],
          [text.tagged, boolean(properties.tagged)],
          [text.layers, boolean(properties.layers)],
          [text.attachments, boolean(properties.attachments)],
          [text.hasXmp, boolean(properties.hasXmp)],
          ...metadataFields
            .filter((key) => key !== 'title' && key !== 'author')
            .map(
              (key) =>
                [text.fields[key], properties.metadata[key] ?? ''] as const,
            ),
          ...(properties.customInfoKeys.length
            ? [[text.custom, properties.customInfoKeys.join(', ')] as const]
            : []),
        ])}
      </details>
      {encryption && (
        <details>
          <summary data-control="security.current-permissions">
            {text.currentPermissions}
          </summary>
          {rows([
            [text.print, text.printLevels[encryption.permissions.print]],
            ...Object.entries(text.permissionLabels).map(
              ([key, label]) =>
                [
                  label,
                  boolean(
                    encryption.permissions[
                      key as keyof typeof encryption.permissions
                    ] === true,
                  ),
                ] as const,
            ),
          ])}
          <p>{text.permissionHint}</p>
        </details>
      )}
    </>
  );
}
