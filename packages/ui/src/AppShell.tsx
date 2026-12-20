import { ImagesToPdf } from './conversion/ImagesToPdf';
import {
  useCallback,
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { CompositionWorkspace } from './composition/Workspace';
import type { LeaveGuard, RegisterGuard } from './composition/runtime';
import { Viewer, type ViewerRuntime } from './viewer/Viewer';
import {
  isLocale,
  locales,
  messages,
  readLocale,
  saveLocale,
  type Locale,
} from '@pdf/i18n';

export interface AppShellProps {
  readonly platform: 'web' | 'desktop';
  readonly initialLocale?: Locale;
  readonly runtime?: ViewerRuntime;
  readonly initialTool?: 'compress';
  readonly appVersion?: string;
}
const CompressionWorkspace = lazy(async () => ({
  default: (await import('./compression/CompressionWorkspace'))
    .CompressionWorkspace,
}));
const SecurityWorkspace = lazy(async () => ({
  default: (await import('./document-security/SecurityWorkspace'))
    .SecurityWorkspace,
}));
const RedactionWorkspace = lazy(async () => ({
  default: (await import('./redaction/RedactionWorkspace')).RedactionWorkspace,
}));
function browserStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
const subscribeHydration = () => () => {};
const clientReady = () => true;
const serverReady = () => false;
export function AppShell({
  platform,
  initialLocale = 'en',
  runtime,
  initialTool,
  appVersion,
}: AppShellProps) {
  const [locale, setLocale] = useState<Locale>(() =>
    platform === 'desktop' && typeof window !== 'undefined'
      ? readLocale(browserStorage(), navigator.languages)
      : initialLocale,
  );
  useEffect(() => {
    document.documentElement.lang = locale;
    document.title =
      platform === 'desktop'
        ? messages[locale].brand
        : initialTool === 'compress'
          ? `${messages[locale].compression.title} · ${messages[locale].brand}`
          : messages[locale].seoTitle;
  }, [initialTool, locale, platform]);
  const interactive = useSyncExternalStore(
    subscribeHydration,
    clientReady,
    serverReady,
  );
  const text = messages[locale];
  const [tool, setTool] = useState<
    | 'viewer'
    | 'merge'
    | 'split'
    | 'images'
    | 'raster'
    | 'compress'
    | 'security'
    | 'redact'
  >(initialTool ?? 'viewer');
  const tools = [
    { id: 'viewer', label: text.composition.viewer },
    { id: 'merge', label: text.composition.merge },
    { id: 'split', label: text.composition.split },
    ...(runtime?.conversion
      ? ([
          { id: 'images', label: text.conversion.imagesToPdf },
          { id: 'raster', label: text.conversion.pdfToImages },
        ] as const)
      : []),
    ...(runtime?.createCompressionEngine
      ? [{ id: 'compress' as const, label: text.compression.title }]
      : []),
    ...(runtime?.createDocumentSecurityEngine
      ? [{ id: 'security' as const, label: text.security.title }]
      : []),
    ...(runtime?.createRedactionEngine
      ? [{ id: 'redact' as const, label: text.redaction.title }]
      : []),
  ] as const;
  const leave = useRef<LeaveGuard | null>(null);
  const registerGuard: RegisterGuard = useCallback((guard) => {
    leave.current = guard;
    return () => {
      if (leave.current === guard) leave.current = null;
    };
  }, []);
  const changeTool = (next: typeof tool) => {
    if (next === tool) return;
    const change = () => setTool(next);
    if (leave.current)
      leave.current(
        change,
        (tool === 'viewer' || tool === 'raster') &&
          (next === 'viewer' || next === 'raster'),
      );
    else change();
  };
  function changeLocale(value: string) {
    if (!isLocale(value)) return;
    if (platform === 'web') {
      const navigate = () => {
        saveLocale(browserStorage(), value);
        const segments = window.location.pathname.split('/');
        segments[1] = value;
        window.location.assign(segments.join('/'));
      };
      if (
        (tool === 'compress' || tool === 'security' || tool === 'redact') &&
        leave.current
      )
        leave.current(navigate);
      else navigate();
    } else {
      saveLocale(browserStorage(), value);
      setLocale(value);
    }
  }
  return (
    <div className="app-shell" data-platform={platform}>
      <header className="site-header">
        <span className="wordmark">
          <span className="brand-icon" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              width="24"
              height="24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <path d="M4 9V3l6 4h4l6-4v6c2 2 2 8-1 10s-11 2-14 0S2 11 4 9Z" />
              <path d="M8 12h1m6 0h1m-5 4h2" />
            </svg>
          </span>
          {text.brand}
        </span>
        {runtime?.composition && (
          <>
            <nav
              className="tool-navigation"
              aria-label={text.composition.tools}
            >
              {tools.map(({ id, label }) => (
                <button
                  key={id}
                  data-control={`workspace.${id}`}
                  disabled={!interactive}
                  aria-pressed={tool === id}
                  onClick={() => changeTool(id)}
                >
                  {label}
                </button>
              ))}
            </nav>
            <label className="compact-workspace">
              <span>{text.composition.tools}</span>
              <select
                data-control="workspace.switch"
                disabled={!interactive}
                value={tool}
                onChange={(event) => {
                  const next = tools.find(
                    ({ id }) => id === event.target.value,
                  );
                  if (next) changeTool(next.id);
                }}
              >
                {tools.map(({ id, label }) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <label className="locale-picker">
          {text.language}
          <select
            data-control="workspace.language"
            disabled={!interactive}
            value={locale}
            onChange={(event) => changeLocale(event.target.value)}
          >
            {locales.map((language) => (
              <option key={language} value={language}>
                {text.languages[language]}
              </option>
            ))}
          </select>
        </label>
      </header>
      <main className="workspace">
        <div className="privacy-line">
          <h1 id="privacy-title">{text.privacy}</h1>
          {platform === 'desktop' && (
            <p className="offline-note">{text.offline}</p>
          )}
        </div>
        {runtime ? (
          <>
            {tool === 'redact' && runtime.createRedactionEngine ? (
              <Suspense
                fallback={<p role="status">{text.redaction.loading}</p>}
              >
                <RedactionWorkspace
                  runtime={runtime}
                  text={text.redaction}
                  interactive={interactive}
                  registerGuard={registerGuard}
                />
              </Suspense>
            ) : tool === 'security' && runtime.createDocumentSecurityEngine ? (
              <Suspense fallback={<p role="status">{text.security.working}</p>}>
                <SecurityWorkspace
                  runtime={runtime}
                  allText={text}
                  locale={locale}
                  interactive={interactive}
                  registerGuard={registerGuard}
                />
              </Suspense>
            ) : tool === 'compress' && runtime.createCompressionEngine ? (
              <Suspense
                fallback={<p role="status">{text.compression.loading}</p>}
              >
                <CompressionWorkspace
                  runtime={runtime}
                  allText={text}
                  locale={locale}
                  interactive={interactive}
                  registerGuard={registerGuard}
                />
              </Suspense>
            ) : tool === 'images' && runtime.conversion ? (
              <ImagesToPdf
                runtime={runtime}
                text={text}
                platform={platform}
                registerGuard={registerGuard}
              />
            ) : tool === 'viewer' ||
              tool === 'raster' ||
              !runtime.composition ? (
              <Viewer
                interactive={interactive}
                runtime={runtime}
                rasterMode={tool === 'raster'}
                allText={text}
                platform={platform}
                text={text.viewer}
                registerGuard={registerGuard}
              />
            ) : (
              <CompositionWorkspace
                key={tool}
                runtime={runtime}
                mode={tool === 'split' ? 'split' : 'merge'}
                platform={platform}
                text={text}
                registerGuard={registerGuard}
              />
            )}
          </>
        ) : (
          <p>{text.foundationBody}</p>
        )}
      </main>
      <footer className="site-footer">
        <span>{text.brand}</span>
        <span>
          {platform === 'web' ? text.webLabel : text.desktopLabel}
          {platform === 'desktop' && appVersion && (
            <span data-control="workspace.app-version">
              {' '}
              · {text.appVersion.replace('{version}', appVersion)}
            </span>
          )}
        </span>
      </footer>
      {/* Future isolated ad view is a sibling of workspace, with its own reserved row.
          Null provider renders nothing. Never overlay the document canvas. */}
      <div id="optional-ad-slot" className="ad-slot" hidden />
    </div>
  );
}
