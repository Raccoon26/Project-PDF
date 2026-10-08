import { useEffect, useState } from 'react';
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
}
function browserStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
export function AppShell({
  platform,
  initialLocale = 'en',
  runtime,
}: AppShellProps) {
  const [locale, setLocale] = useState<Locale>(() =>
    platform === 'desktop' && typeof window !== 'undefined'
      ? readLocale(browserStorage(), navigator.languages)
      : initialLocale,
  );
  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = messages[locale].seoTitle;
  }, [locale]);
  const text = messages[locale];
  function changeLocale(value: string) {
    if (!isLocale(value)) return;
    saveLocale(browserStorage(), value);
    if (platform === 'web') {
      const segments = window.location.pathname.split('/');
      segments[1] = value;
      window.location.assign(segments.join('/'));
    } else {
      setLocale(value);
    }
  }
  return (
    <div className="app-shell">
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
        <label className="locale-picker">
          {text.language}
          <select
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
        <h1 id="privacy-title">{text.privacy}</h1>
        {platform === 'desktop' && (
          <p className="offline-note">{text.offline}</p>
        )}
        {runtime ? (
          <Viewer runtime={runtime} platform={platform} text={text.viewer} />
        ) : (
          <p>{text.foundationBody}</p>
        )}
      </main>
      <footer className="site-footer">
        <span>{text.brand}</span>
        <span>{platform === 'web' ? text.webLabel : text.desktopLabel}</span>
      </footer>
      {/* Future isolated ad view is a sibling of workspace, with its own reserved row.
          Null provider renders nothing. Never overlay the document canvas. */}
      <div id="optional-ad-slot" className="ad-slot" hidden />
    </div>
  );
}
