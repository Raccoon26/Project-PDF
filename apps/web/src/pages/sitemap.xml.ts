import type { APIRoute } from 'astro';
import { locales } from '@pdf/i18n';
import { pageSeo } from '@pdf/seo';
function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}
export const GET: APIRoute = ({ site }) => {
  if (!site) throw new Error('Site origin is required');
  const entries = locales.flatMap((locale) =>
    [undefined, 'compress'].map((tool) => {
      const seo = pageSeo(site, locale, tool);
      return `<url><loc>${escapeXml(seo.canonical)}</loc>${seo.alternates.map(({ language, href }) => `<xhtml:link rel="alternate" hreflang="${language}" href="${escapeXml(href)}"/>`).join('')}<xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(seo.defaultHref)}"/></url>`;
    }),
  );
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${entries.join('')}</urlset>`,
    { headers: { 'Content-Type': 'application/xml' } },
  );
};
