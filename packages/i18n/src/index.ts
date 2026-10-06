import en from './locales/en/common.json' with { type: 'json' };
import ja from './locales/ja/common.json' with { type: 'json' };
import ko from './locales/ko/common.json' with { type: 'json' };
export const locales = ['ja', 'en', 'ko'] as const;
export type Locale = (typeof locales)[number];
export type Messages = typeof en;
export const messages: Record<Locale, Messages> = { en, ja, ko };
export const localeStorageKey = 'pdf-platform.locale';
export function isLocale(value: unknown): value is Locale {
  return (
    typeof value === 'string' && locales.some((locale) => locale === value)
  );
}
/** Explicit URL/manual choice wins; preference wins over browser/OS language. */
export function resolveLocale(
  preferred: unknown,
  languages: readonly string[],
): Locale {
  if (isLocale(preferred)) return preferred;
  for (const language of languages) {
    const base = language.toLowerCase().split(/[-_]/)[0];
    if (isLocale(base)) return base;
  }
  return 'en';
}
export interface LocaleStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
export function readLocale(
  storage: LocaleStorage | undefined,
  languages: readonly string[],
): Locale {
  try {
    return resolveLocale(storage?.getItem(localeStorageKey), languages);
  } catch {
    return resolveLocale(undefined, languages);
  }
}
export function saveLocale(
  storage: LocaleStorage | undefined,
  locale: Locale,
): void {
  try {
    storage?.setItem(localeStorageKey, locale);
  } catch {
    /* Privacy mode may deny storage. */
  }
}
