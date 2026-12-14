import {
  DocumentSecurityError,
  documentSecurityPolicy,
  metadataFields,
  type DocumentMetadata,
  type MetadataField,
} from '@pdf/pdf-core';
import { SaxesParser, type SaxesAttributeNS } from 'saxes';

const namespaces = {
  rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
  dc: 'http://purl.org/dc/elements/1.1/',
  xmp: 'http://ns.adobe.com/xap/1.0/',
  pdf: 'http://ns.adobe.com/pdf/1.3/',
  x: 'adobe:ns:meta/',
} as const;
type Namespace = keyof typeof namespaces;
interface Element {
  readonly name: string;
  readonly uri: string;
  readonly local: string;
  readonly attrs: SaxesAttributeNS[];
  children: (Element | string)[];
}
type Property = readonly [Namespace, string, ('Alt' | 'Seq' | 'Bag')?];
const properties: Record<MetadataField, readonly [Property, ...Property[]]> = {
  title: [
    ['dc', 'title', 'Alt'],
    ['pdf', 'Title'],
    ['xmp', 'Title'],
  ],
  author: [
    ['dc', 'creator', 'Seq'],
    ['pdf', 'Author'],
    ['xmp', 'Author'],
  ],
  subject: [
    ['dc', 'description', 'Alt'],
    ['pdf', 'Subject'],
    ['xmp', 'Description'],
  ],
  keywords: [
    ['pdf', 'Keywords'],
    ['dc', 'subject', 'Bag'],
    ['xmp', 'Keywords'],
  ],
  creator: [
    ['xmp', 'CreatorTool'],
    ['pdf', 'Creator'],
  ],
  producer: [['pdf', 'Producer']],
  created: [
    ['xmp', 'CreateDate'],
    ['pdf', 'CreationDate'],
  ],
  modified: [
    ['xmp', 'ModifyDate'],
    ['pdf', 'ModDate'],
  ],
  language: [['dc', 'language', 'Bag']],
};
const xmlns = 'http://www.w3.org/2000/xmlns/';
const xml = 'http://www.w3.org/XML/1998/namespace';
const invalid = () => new DocumentSecurityError('invalid-metadata');
const attr = (
  prefix: string,
  local: string,
  uri: string,
  value: string,
): SaxesAttributeNS => ({
  prefix,
  local,
  uri,
  value,
  name: prefix ? `${prefix}:${local}` : local,
});
function declare(prefix: Namespace) {
  return attr('xmlns', prefix, xmlns, namespaces[prefix]);
}
function node(
  prefix: Namespace,
  local: string,
  attrs: SaxesAttributeNS[] = [],
  children: Element['children'] = [],
): Element {
  return {
    name: `${prefix}:${local}`,
    local,
    uri: namespaces[prefix],
    attrs,
    children,
  };
}
function is(
  value: Element | SaxesAttributeNS,
  prefix: Namespace,
  local: string,
) {
  return value.uri === namespaces[prefix] && value.local === local;
}
function elements(element: Element) {
  return element.children.filter(
    (child): child is Element => typeof child !== 'string',
  );
}
const utf8 = new TextEncoder();

export function parseXmp(bytes: Uint8Array) {
  if (bytes.length > documentSecurityPolicy.maxXmpBytes) throw invalid();
  const lead = bytes[0];
  const next = bytes[1];
  const encoding =
    (lead === 0xfe && next === 0xff) || (lead === 0 && next === 60)
      ? 'utf-16be'
      : (lead === 0xff && next === 0xfe) || (lead === 60 && next === 0)
        ? 'utf-16le'
        : 'utf-8';
  const stack: Element[] = [];
  let root: Element | undefined;
  let count = 0;
  const parser = new SaxesParser({ xmlns: true });
  const append = (value: string) => stack.at(-1)?.children.push(value);
  parser.on('text', append);
  parser.on('cdata', append);
  parser.on('doctype', () => {
    throw invalid();
  });
  parser.on('processinginstruction', ({ target }) => {
    if (target !== 'xpacket') throw invalid();
  });
  parser.on('error', () => {
    throw invalid();
  });
  parser.on('opentag', (tag) => {
    count += 1 + Object.keys(tag.attributes).length;
    if (count > 16_384 || stack.length >= 32) throw invalid();
    const entry: Element = {
      name: tag.name,
      local: tag.local,
      uri: tag.uri,
      attrs: Object.values(tag.attributes),
      children: [],
    };
    const parent = stack.at(-1);
    if (parent) parent.children.push(entry);
    else root = entry;
    stack.push(entry);
  });
  parser.on('closetag', () => {
    stack.pop();
  });
  try {
    parser
      .write(new TextDecoder(encoding, { fatal: true }).decode(bytes))
      .close();
  } catch {
    throw invalid();
  }
  if (!root) throw invalid();
  rdfRoot(root);
  return root;
}

function rdfRoot(root: Element) {
  if (is(root, 'rdf', 'RDF')) return root;
  const candidates = is(root, 'x', 'xmpmeta')
    ? elements(root).filter((value) => is(value, 'rdf', 'RDF'))
    : [];
  if (candidates.length !== 1) throw invalid();
  return candidates[0]!;
}
function descriptions(root: Element) {
  const children = elements(rdfRoot(root));
  if (children.some((value) => !is(value, 'rdf', 'Description')))
    throw invalid();
  return children;
}
function textValue(entry: Element): string {
  const container = elements(entry).find((child) =>
    ['Alt', 'Bag', 'Seq'].some((type) => is(child, 'rdf', type)),
  );
  if (container) {
    const items = elements(container).filter((child) => is(child, 'rdf', 'li'));
    if (container.local === 'Alt') {
      const preferred =
        items.find((item) =>
          item.attrs.some(
            (a) =>
              a.uri === xml && a.local === 'lang' && a.value === 'x-default',
          ),
        ) ?? items[0];
      return preferred ? textValue(preferred) : '';
    }
    return items.map(textValue).filter(Boolean).join(', ');
  }
  return entry.children.filter((child) => typeof child === 'string').join('');
}
export function xmpMetadata(root: Element): DocumentMetadata {
  const entries = descriptions(root);
  const output: DocumentMetadata = {};
  for (const field of metadataFields) {
    for (const [prefix, local] of properties[field]) {
      for (const entry of entries) {
        const value = entry.attrs.find((attribute) =>
          is(attribute, prefix, local),
        );
        const child = elements(entry).find((element) =>
          is(element, prefix, local),
        );
        const text = value?.value ?? (child ? textValue(child) : undefined);
        if (text !== undefined) {
          output[field] = text;
          break;
        }
      }
      if (output[field] !== undefined) break;
    }
  }
  return output;
}

function escapeXml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll('\r', '&#13;');
}
function serialize(element: Element): string {
  const attributes = element.attrs
    .map(
      (a) =>
        ` ${a.name}="${escapeXml(a.value).replaceAll('\n', '&#10;').replaceAll('\t', '&#9;')}"`,
    )
    .join('');
  if (!element.children.length) return `<${element.name}${attributes}/>`;
  const body = element.children
    .map((child) =>
      typeof child === 'string' ? escapeXml(child) : serialize(child),
    )
    .join('');
  return `<${element.name}${attributes}>${body}</${element.name}>`;
}

export function updateXmp(
  root: Element | undefined,
  changes: Partial<Record<MetadataField, string | null>>,
) {
  const document =
    root ??
    node(
      'x',
      'xmpmeta',
      [declare('x')],
      [node('rdf', 'RDF', [declare('rdf')])],
    );
  const entries = descriptions(document);
  const target = node('rdf', 'Description', [
    declare('rdf'),
    attr('rdf', 'about', namespaces.rdf, ''),
  ]);
  for (const field of metadataFields) {
    const value = changes[field];
    if (value === undefined) continue;
    const matches = (item: Element | SaxesAttributeNS) =>
      properties[field].some(([prefix, local]) => is(item, prefix, local));
    for (const entry of entries) {
      entry.children = entry.children.filter(
        (child) => typeof child === 'string' || !matches(child),
      );
      for (let i = entry.attrs.length - 1; i >= 0; i--)
        if (matches(entry.attrs[i]!)) entry.attrs.splice(i, 1);
    }
    if (value === null) continue;
    const [prefix, local, container] = properties[field][0];
    target.children.push(
      node(
        prefix,
        local,
        [declare(prefix)],
        container
          ? [
              node(
                'rdf',
                container,
                [],
                [
                  node(
                    'rdf',
                    'li',
                    container === 'Alt'
                      ? [attr('xml', 'lang', xml, 'x-default')]
                      : [],
                    [value],
                  ),
                ],
              ),
            ]
          : [value],
      ),
    );
  }
  if (target.children.length) rdfRoot(document).children.push(target);
  const result = utf8.encode(serialize(document));
  if (result.byteLength > documentSecurityPolicy.maxXmpBytes) throw invalid();
  parseXmp(result);
  return result;
}
