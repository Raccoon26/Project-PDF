import { describe, expect, it } from 'vitest';
import {
  locales,
  messages,
  readLocale,
  resolveLocale,
  saveLocale,
} from './index';
describe('locale selection and catalog parity', () => {
  it.each([
    ['ja-JP', 'ja'],
    ['ko-KR', 'ko'],
    ['en-US', 'en'],
    ['zh-CN', 'en'],
    ['KO_kr', 'ko'],
  ])('detects %s', (input, expected) => {
    expect(resolveLocale(null, [input])).toBe(expected);
  });
  it('uses manual choice before OS language', () => {
    expect(resolveLocale('ko', ['ja-JP'])).toBe('ko');
  });
  it('searches fallback browser languages', () => {
    expect(resolveLocale('invalid', ['fr', 'ja'])).toBe('ja');
  });
  it('works when browser storage is denied', () => {
    const denied = {
      getItem() {
        throw new Error('denied');
      },
      setItem() {
        throw new Error('denied');
      },
    };
    expect(readLocale(denied, ['ko'])).toBe('ko');
    expect(() => saveLocale(denied, 'ja')).not.toThrow();
  });
  it('has the same nonempty translation keys in every catalog', () => {
    for (const locale of locales) {
      expect(Object.keys(messages[locale]).sort()).toEqual(
        Object.keys(messages.en).sort(),
      );
      for (const value of Object.values(messages[locale]))
        expect(
          typeof value === 'string'
            ? value.trim().length
            : Object.keys(value).length,
        ).toBeGreaterThan(0);
    }
  });
});
