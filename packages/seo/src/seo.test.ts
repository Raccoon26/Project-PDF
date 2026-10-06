import { describe, expect, it } from 'vitest';
import {
  localizedPath,
  pageSeo,
  resolveSiteUrl,
  serializeStructuredData,
} from './index';
describe('static international SEO', () => {
  it('uses preview and then explicit origin without a fixed production domain', () => {
    expect(resolveSiteUrl().origin).toBe('http://localhost:4321');
    expect(resolveSiteUrl(undefined, 'https://branch.pages.dev').origin).toBe(
      'https://branch.pages.dev',
    );
    expect(
      resolveSiteUrl('https://pdf.example', 'https://branch.pages.dev').origin,
    ).toBe('https://pdf.example');
  });
  it.each([
    'http://pdf.example',
    'https://user:secret@pdf.example',
    'https://pdf.example/base',
    'https://pdf.example?x=1',
    'javascript:alert(1)',
  ])('rejects invalid origin %s', (url) => {
    expect(() => resolveSiteUrl(url)).toThrow();
  });
  it('generates canonical and reciprocal language paths for future tools', () => {
    const seo = pageSeo(
      resolveSiteUrl('https://pdf.example'),
      'ko',
      'compress',
    );
    expect(seo.canonical).toBe('https://pdf.example/ko/pdf/compress/');
    expect(seo.alternates.map(({ language }) => language)).toEqual([
      'ja',
      'en',
      'ko',
    ]);
    expect(seo.defaultHref).toBe('https://pdf.example/en/pdf/compress/');
  });
  it('rejects path traversal in tool slugs', () => {
    expect(() => localizedPath('en', '../secret')).toThrow();
  });
  it('escapes script breakout in structured data', () => {
    expect(
      serializeStructuredData({ name: '</script><script>alert(1)</script>' }),
    ).not.toContain('<');
  });
});
