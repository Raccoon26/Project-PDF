import { useEffect, useState } from 'react';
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
}
function browserStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
export function AppShell({ platform, initialLocale = 'en' }: AppShellProps) {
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
            P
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
        <section className="hero" aria-labelledby="privacy-title">
          <p className="eyebrow">{text.eyebrow}</p>
          <h1 id="privacy-title">{text.privacy}</h1>
          <p className="intro">{text.intro}</p>
          {platform === 'desktop' && (
            <p className="offline-note">{text.offline}</p>
          )}
          <div className="preview-card">
            <span className="badge">{text.preview}</span>
            <h2>{text.foundationTitle}</h2>
            <p>{text.foundationBody}</p>
          </div>
        </section>
        <section className="principles">
          <article>
            <h2>{text.localTitle}</h2>
            <p>{text.localBody}</p>
          </article>
          <article>
            <h2>{text.freeTitle}</h2>
            <p>{text.freeBody}</p>
          </article>
          <article>
            <h2>{text.futureTitle}</h2>
            <p>{text.futureBody}</p>
          </article>
        </section>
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
