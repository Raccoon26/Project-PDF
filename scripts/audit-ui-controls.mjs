import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join, relative, resolve } from 'node:path';
import ts from 'typescript';

const [
  baselinePath,
  capturePath,
  tracePath,
  outputPath,
  correctedBaselinePath,
] = process.argv.slice(2);
if (!baselinePath || !capturePath || !tracePath || !outputPath) {
  throw new Error(
    'Expected baseline matrix, current capture, action trace index and output paths.',
  );
}
const root = resolve('.');
const readJson = async (path) =>
  JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''));
const [baseline, capture, trace] = await Promise.all(
  [baselinePath, capturePath, tracePath].map(readJson),
);
const correctedBaseline = correctedBaselinePath
  ? await readJson(correctedBaselinePath)
  : null;
const languages = ['en', 'ja', 'ko'];
function flatten(tree, parent = '') {
  return Object.fromEntries(
    Object.entries(tree).flatMap(([key, value]) => {
      const path = parent ? parent + '.' + key : key;
      return typeof value === 'string'
        ? [[path, value]]
        : Object.entries(flatten(value, path));
    }),
  );
}
const translations = Object.fromEntries(
  await Promise.all(
    languages.map(async (locale) => [
      locale,
      flatten(
        await readJson(
          join(root, 'packages/i18n/src/locales', locale, 'common.json'),
        ),
      ),
    ]),
  ),
);
const normalize = (value) =>
  value
    .normalize('NFKC')
    .replace(/^\s*[↶↷−+⇥×□›‹]+\s*/u, '')
    .replace(/\s*%\s*$/u, '')
    .trim()
    .replace(/\s+/gu, ' ')
    .toLowerCase();
const shortHash = (value) =>
  createHash('sha256').update(value).digest('hex').slice(0, 12);
const tags = new Set([
  'button',
  'input',
  'select',
  'textarea',
  'summary',
  'ToolButton',
  'ToolDisclosure',
  'DockDivider',
]);
const source = [];
const occurrences = new Map();
async function scan(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      await scan(path);
      continue;
    }
    if (!entry.name.endsWith('.tsx') || entry.name.endsWith('.test.tsx'))
      continue;
    const file = ts.createSourceFile(
      path,
      await readFile(path, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    function visit(node) {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const tag = node.tagName.getText(file);
        const attributes = new Map(
          node.attributes.properties
            .filter(ts.isJsxAttribute)
            .map((attribute) => [
              attribute.name.getText(file),
              attribute.initializer?.getText(file),
            ]),
        );
        if (
          tags.has(tag) ||
          /^"(?:button|switch|separator|tab|menuitem)"$/.test(
            attributes.get('role') ?? '',
          )
        ) {
          let scope = node.parent;
          while (
            scope &&
            !ts.isFunctionDeclaration(scope) &&
            !ts.isVariableDeclaration(scope)
          )
            scope = scope.parent;
          const scopeName =
            scope?.name?.getText(file) ?? basename(path, '.tsx');
          const content = ts.isJsxElement(node.parent)
            ? node.parent.children
                .filter(
                  (child) => ts.isJsxExpression(child) || ts.isJsxText(child),
                )
                .map((child) => child.getText(file).trim())
                .filter(Boolean)
                .join(' ')
            : '';
          let labelParent = node.parent;
          while (
            labelParent &&
            ts.isJsxElement(labelParent) &&
            labelParent.openingElement.tagName.getText(file) !== 'label'
          ) {
            labelParent = labelParent.parent;
          }
          const labelText =
            labelParent &&
            ts.isJsxElement(labelParent) &&
            labelParent.openingElement.tagName.getText(file) === 'label'
              ? labelParent.children
                  .filter(
                    (child) => ts.isJsxText(child) || ts.isJsxExpression(child),
                  )
                  .map((child) => child.getText(file).trim())
                  .filter(Boolean)
                  .join(' ')
              : '';
          const label =
            attributes.get('aria-label') ??
            attributes.get('label') ??
            (labelText || content);
          const handlers = [...attributes].filter(([name]) =>
            /^on[A-Z]/.test(name),
          );
          const location = relative(root, path).replaceAll('\\', '/');
          const fingerprint = JSON.stringify([
            location,
            scopeName,
            tag,
            label,
            handlers,
          ]).replace(/\s+/gu, '');
          const staticId = attributes
            .get('data-control')
            ?.match(/^"([a-z][a-z.-]+)"$/u)?.[1];
          const baseId = staticId ?? scopeName + '.' + shortHash(fingerprint);
          const ordinal = (occurrences.get(baseId) ?? 0) + 1;
          occurrences.set(baseId, ordinal);
          source.push({
            id: ordinal === 1 ? baseId : baseId + '.' + ordinal,
            file: location,
            line:
              file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
            surface: scopeName,
            tag,
            accessibleLabelExpression: label,
            availability: [...attributes].filter(([name]) =>
              [
                'disabled',
                'hidden',
                'aria-disabled',
                'aria-busy',
                'aria-pressed',
                'aria-expanded',
              ].includes(name),
            ),
            actions: handlers.map(([name, value]) => ({
              name,
              expression: value,
            })),
          });
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(file);
  }
}
await scan(join(root, 'packages/ui/src'));
const actions = Object.entries(trace.results)
  .map(([selector, evidence]) => {
    const locators = selector.split(' >> ');
    const locator =
      locators.findLast((part) =>
        /^(internal:role=|internal:label=|internal:text=)/u.test(part),
      ) ?? '';
    const quoted = locator.match(
      /(?:name=|internal:label=|internal:text=)("(?:[^"\\]|\\.)*")/u,
    )?.[1];
    const id = selector.match(/data-control=["']([^"']+)["']/u)?.[1];
    return {
      selector,
      id,
      label: quoted ? normalize(JSON.parse(quoted)) : '',
      role: locator.match(/^internal:role=(\w+)/u)?.[1] ?? '',
      ...evidence,
    };
  })
  .filter(({ actions: kinds }) =>
    kinds.some((kind) => !['focus', 'hover'].includes(kind)),
  );
const structural = {
  'viewer.page': ['.page-form input'],
  'viewer.controls.viewOptions': ['.view-disclosure summary'],
  'viewer.management.more': ['.page-more summary'],
  'viewer.thumbnails': ['[data-control="view.thumbnails"]'],
};
const expectedOutcomes = {
  'workspace.switch':
    'Switch workspaces or retain the current document on cancel.',
  'workspace.language':
    'Render the selected language with localized accessible names.',
  'document.open':
    'Open the selected PDF or preserve the current document on cancel.',
  'document.close':
    'Close the PDF and release its resources after confirming any edits.',
  'document.save': 'Write a validated PDF copy or allow cancellation.',
  'history.undo': 'Restore the last committed edit.',
  'history.redo': 'Apply the edit that was undone.',
  'view.thumbnails': 'Toggle the rail and retain the viewed document position.',
  'pages.select-all': 'Select all logical pages.',
  'pages.clear-selection':
    'Clear selection and disable selection-only commands.',
  'pages.duplicate': 'Insert a copy of the selected pages.',
  'pages.delete': 'Remove the selected pages after confirmation.',
  'pages.move-before': 'Move selected pages before the requested page.',
  'object.add-image':
    'Place and select the chosen local image on the current page.',
  'object.choose-shape': 'Activate the chosen shape placement tool.',
  'search.open': 'Open search and focus the query.',
  'search.close': 'Close search and restore focus.',
  'decorations.preview-page':
    'Navigate on valid input and restore the displayed number on invalid input.',
  'decorations.close': 'Close the decorations inspector.',
};
const excludes = new Set([
  'group',
  'region',
  'complementary',
  'list',
  'listitem',
  'heading',
  'dialog',
  'form',
  'status',
  'navigation',
]);
function evidenceFor(record) {
  const label = normalize(record.label);
  const role =
    { BUTTON: 'button', SELECT: 'combobox', TEXTAREA: 'textbox', SUMMARY: '' }[
      record.tag
    ] ??
    {
      number: 'spinbutton',
      file: '',
      checkbox: 'checkbox',
      range: 'slider',
      search: 'searchbox',
    }[record.type] ??
    'textbox';
  const matching = Object.entries(translations.en).flatMap(([key]) =>
    languages
      .filter((language) => {
        const value = normalize(translations[language][key] ?? '');
        return (
          !!value &&
          (value === label ||
            (record.tag === 'SELECT' && label.startsWith(value)))
        );
      })
      .map((language) => ({ key, language })),
  );
  const dynamicPage = languages.some((language) =>
    new RegExp(
      '^' + normalize(translations[language]['viewer.page']) + ' \\d+$',
      'u',
    ).test(label),
  );
  const exactKeys = [...new Set(matching.map(({ key }) => key))];
  const labels =
    exactKeys.length === 1
      ? Object.fromEntries(
          languages.map((language) => [
            language,
            translations[language][exactKeys[0]],
          ]),
        )
      : null;
  const variants = new Set(Object.values(labels ?? {}).map(normalize));
  const ids = exactKeys.flatMap((key) => structural[key] ?? []);
  const matches = actions.filter((item) => {
    if (record.id && item.id === record.id) return true;
    if (ids.includes(item.selector)) return true;
    if (excludes.has(item.role) || (item.role && role && item.role !== role))
      return false;
    return (
      !!item.label &&
      (item.label === label ||
        variants.has(item.label) ||
        (record.tag === 'SELECT' &&
          item.role === 'combobox' &&
          matching.some(
            ({ key, language }) =>
              normalize(translations[language][key]) === item.label,
          )))
    );
  });
  const knownTokens = exactKeys.map((key) =>
    key.split('.').slice(-2).join('.'),
  );
  const exactDefinitions = source.filter(
    (item) =>
      (record.id && item.id === record.id) ||
      knownTokens.some((key) =>
        item.accessibleLabelExpression.includes('.' + key),
      ),
  );
  const tagAliases = {
    BUTTON: ['button', 'ToolButton'],
    SUMMARY: ['summary', 'ToolDisclosure'],
  };
  const eligibleTags = tagAliases[record.tag] ?? [record.tag.toLowerCase()];
  const leafKeys = exactKeys.map((key) => key.split('.').at(-1));
  const possibleDefinitions = source.filter(
    (item) =>
      eligibleTags.includes(item.tag) &&
      [
        ...item.accessibleLabelExpression.matchAll(
          /\.([a-zA-Z][a-zA-Z0-9_]*)/gu,
        ),
      ].some(([, leaf]) => leafKeys.includes(leaf)),
  );
  const definitions = exactDefinitions.length
    ? exactDefinitions
    : possibleDefinitions.length === 1
      ? possibleDefinitions
      : [];
  const observed = matches.length > 0;
  const matchedExact = matches.some(
    (item) =>
      (label && item.label === label) || (record.id && item.id === record.id),
  );
  const controls = record.seen ?? [];
  const id =
    record.id ??
    (dynamicPage
      ? 'viewer.thumbnail.page'
      : exactKeys.length === 1
        ? exactKeys[0]
        : 'rendered.' + shortHash(record.key));
  return {
    ...record,
    id,
    expectedResult: expectedOutcomes[id] ?? null,
    localeLabels: labels,
    sourceDefinitions: definitions.map(({ id, file, line }) => ({
      id,
      file,
      line,
    })),
    ambiguousDefinitionIds: definitions.length
      ? []
      : possibleDefinitions.map(({ id }) => id),
    dynamicPage,
    activationEvidence: matches,
    evidenceKind: matchedExact
      ? 'exact-action'
      : observed
        ? 'localized-or-structural-action'
        : 'unlinked',
    mouse: matches.some(({ actions: kinds }) => kinds.includes('click')),
    keyboard: matches.some(({ actions: kinds }) => kinds.includes('press')),
    emulatedTouch: matches.some(({ actions: kinds }) => kinds.includes('tap')),
    disabledObserved: record.disabled,
    loadingScene: controls.includes('10-controlled-loading'),
    errorScene: controls.includes('09-invalid-input'),
    reasonUnlinked: observed
      ? null
      : 'No exact or unambiguous locale/structure match in the supplied executed trace index.',
  };
}
const current = Object.entries(capture.controls).map(([key, value]) =>
  evidenceFor({ key, ...value }),
);
const sourceCoverage = new Map();
for (const row of current) {
  for (const definition of row.sourceDefinitions) {
    const identities = sourceCoverage.get(definition.id) ?? new Set();
    identities.add(row.id);
    sourceCoverage.set(definition.id, identities);
  }
}
const families = {
  AppShell: ['foundation', 'design', 'interaction', 'control-verification'],
  PagePlan: ['composition'],
  Workspace: ['composition', 'design'],
  ImagesToPdf: ['conversion', 'design'],
  PdfToImages: ['conversion', 'design', 'text-editing'],
  Annotations: ['annotations'],
  CropHandles: ['geometry'],
  DecorationPanel: ['decoration', 'signatures', 'control-verification'],
  DecorationPreview: ['decoration', 'signatures'],
  DigitalSignatures: ['signatures'],
  DockDivider: ['interaction', 'document-workspace'],
  DocumentView: [
    'viewer',
    'page-management',
    'interaction',
    'control-verification',
  ],
  GeometryTools: ['geometry', 'interaction'],
  GraphicTools: [
    'graphic-editing',
    'graphic-regression',
    'control-verification',
  ],
  NavigationFields: ['navigation'],
  NavigationTools: ['navigation'],
  PageTools: ['page-management', 'geometry', 'control-verification'],
  ReadingTools: ['reading', 'interaction', 'control-verification'],
  SignatureLibrary: ['signatures'],
  SignaturePad: ['signatures'],
  TextObjects: ['text-editing', 'graphic-editing', 'graphic-regression'],
  TextTools: ['text-editing'],
  ToolButton: ['interaction', 'design'],
  ToolDisclosure: ['interaction', 'design', 'control-verification'],
  Viewer: [
    'viewer',
    'reading',
    'design',
    'interaction',
    'control-verification',
  ],
};
const definitions = source.map((item) => {
  const prefix = families[basename(item.file, '.tsx')] ?? [];
  const keys = new Set(
    [
      ...item.accessibleLabelExpression.matchAll(/\.([a-zA-Z][a-zA-Z0-9_]*)/gu),
    ].map(([, key]) => key),
  );
  const labels = new Set(
    languages.flatMap((language) =>
      Object.entries(translations[language])
        .filter(([key]) => keys.has(key.split('.').at(-1)))
        .map(([, value]) => normalize(value)),
    ),
  );
  const workflowCases = new Set();
  const conditionalEvidence = [];
  for (const action of actions) {
    const cases = action.cases.filter((name) =>
      prefix.some((family) => name.startsWith(family + '-')),
    );
    for (const name of cases) workflowCases.add(name);
    if (
      cases.length &&
      (action.id === item.id || labels.has(action.label)) &&
      !excludes.has(action.role)
    ) {
      conditionalEvidence.push({ selector: action.selector, cases });
    }
  }
  return {
    ...item,
    displayIdentities: [...(sourceCoverage.get(item.id) ?? [])],
    relatedWorkflowCases: [...workflowCases],
    conditionalEvidence,
  };
});
const previousUnlinked = baseline.rows
  .filter((entry) => !entry.activationByName)
  .map(evidenceFor)
  .map((variant) => ({
    ...variant,
    renderedAgain: current.some(({ key }) => key === variant.key),
    hiddenSnapshotArtifact:
      !!correctedBaseline &&
      !variant.label &&
      !Object.hasOwn(correctedBaseline.controls, variant.key),
  }));
const summarize = (rows) => ({
  variants: rows.length,
  exactActions: rows.filter(
    ({ evidenceKind }) => evidenceKind === 'exact-action',
  ).length,
  localizedOrStructural: rows.filter(
    ({ evidenceKind }) => evidenceKind === 'localized-or-structural-action',
  ).length,
  unlinked: rows.filter(({ evidenceKind }) => evidenceKind === 'unlinked')
    .length,
  hiddenSnapshotArtifacts: rows.filter(
    ({ hiddenSnapshotArtifact }) => hiddenSnapshotArtifact,
  ).length,
  repeatedPageVariants: rows.filter(({ dynamicPage }) => dynamicPage).length,
});
const summary = {
  sourceDefinitions: source.length,
  sourceDefinitionsWithDisplayAssociation: sourceCoverage.size,
  sourceDefinitionsWithConditionalMatches: definitions.filter(
    (item) => item.conditionalEvidence.length > 0,
  ).length,
  files: new Set(source.map(({ file }) => file)).size,
  renderedIds: new Set(current.map(({ id }) => id)).size,
  traces: trace.traces,
  current: summarize(current),
  previousUnlinked: summarize(previousUnlinked),
};
await writeFile(
  outputPath,
  JSON.stringify(
    { summary, source: definitions, current, previousUnlinked },
    null,
    2,
  ),
);
console.log(JSON.stringify(summary, null, 2));
