import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Messages = { [key: string]: string | Messages };

function keys(messages: Messages, prefix = ''): string[] {
  return Object.entries(messages).flatMap(([key, value]) =>
    typeof value === 'string' ? [`${prefix}${key}`] : keys(value, `${prefix}${key}.`),
  );
}

/** Keys that exist in one language only. */
export function parityIssues(en: Messages, ar: Messages): string[] {
  const enKeys = new Set(keys(en));
  const arKeys = new Set(keys(ar));
  return [
    ...[...enKeys].filter((key) => !arKeys.has(key)).map((key) => `missing in ar: ${key}`),
    ...[...arKeys].filter((key) => !enKeys.has(key)).map((key) => `missing in en: ${key}`),
  ];
}

const load = (locale: string) =>
  JSON.parse(readFileSync(new URL(`../messages/${locale}.json`, import.meta.url), 'utf8')) as Messages;

describe('EN / AR messages', () => {
  it('have the same keys', () => {
    expect(parityIssues(load('en'), load('ar'))).toEqual([]);
  });

  it('have no empty text', () => {
    for (const locale of ['en', 'ar']) {
      const messages = load(locale);
      const empty = keys(messages).filter((key) => {
        const value = key.split('.').reduce<string | Messages>((node, part) => (node as Messages)[part]!, messages);
        return typeof value !== 'string' || value.trim() === '';
      });
      expect(empty, locale).toEqual([]);
    }
  });

  it('report a key missing in ar.json', () => {
    const en = { landing: { title: 'Title', body: 'Body' } };
    const ar = { landing: { title: 'العنوان' } };
    expect(parityIssues(en, ar)).toEqual(['missing in ar: landing.body']);
  });
});
