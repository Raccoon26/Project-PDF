import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import { loadEnv } from 'vite';
import { resolveSiteUrl } from '@pdf/seo';
// Load optional .env/.env.local before Astro evaluates its site origin.
const environment = loadEnv('', process.cwd(), ['SITE_URL', 'CF_PAGES_URL']);
export default defineConfig({
  output: 'static',
  site: resolveSiteUrl(environment.SITE_URL, environment.CF_PAGES_URL).href,
  trailingSlash: 'always',
  integrations: [react()],
  vite: { build: { assetsInlineLimit: 0 } },
});
