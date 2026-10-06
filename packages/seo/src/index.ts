import { locales, type Locale, messages } from '@pdf/i18n';
/** SITE_URL, then Cloudflare preview URL, then local development. No production default. */
export function resolveSiteUrl(siteUrl?: string, previewUrl?: string): URL {
  const url = new URL(siteUrl || previewUrl || 'http://localhost:4321');
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (
    (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== '/'
  ) {
    throw new Error(
      'SITE_URL must be an HTTPS origin (HTTP is allowed only for localhost).',
    );
  }
  return url;
}
export function localizedPath(locale: Locale, tool?: string): string {
  if (tool !== undefined && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tool))
    throw new Error('Invalid tool slug');
  return tool ? `/${locale}/pdf/${tool}/` : `/${locale}/`;
}
export interface ToolSeoContent {
  readonly title: string;
  readonly description: string;
  readonly guide: readonly string[];
  readonly faq: readonly { question: string; answer: string }[];
  readonly privacyExplanation: string;
  readonly relatedTools: readonly string[];
}
export function pageSeo(
  site: URL,
  locale: Locale,
  tool?: string,
  content?: ToolSeoContent,
) {
  return {
    title: content?.title ?? messages[locale].seoTitle,
    description: content?.description ?? messages[locale].seoDescription,
    canonical: new URL(localizedPath(locale, tool), site).href,
    alternates: locales.map((language) => ({
      language,
      href: new URL(localizedPath(language, tool), site).href,
    })),
    defaultHref: new URL(localizedPath('en', tool), site).href,
  };
}
/** JSON-LD is inert text; escape '<' before embedding to prevent script termination. */
export function serializeStructuredData(value: unknown): string {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}
