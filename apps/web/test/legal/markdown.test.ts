import { describe, expect, it } from 'vitest';
import { LegalSourceError, legalTitle, parseLegalMarkdown } from '../../src/features/legal/markdown';
import { LEGAL_KINDS, readLegalSource } from '../../src/features/legal/source';

describe('legal Markdown', () => {
  it('headings, paragraphs and lists', () => {
    const blocks = parseLegalMarkdown('# Terms\n\nVersion 0.1.\nStill the same paragraph.\n\n## Your account\n\n- One\n- Two\n\n### Small\n\nEnd.\n');
    expect(blocks).toEqual([
      { kind: 'heading', level: 1, text: 'Terms' },
      { kind: 'paragraph', text: 'Version 0.1. Still the same paragraph.' },
      { kind: 'heading', level: 2, text: 'Your account' },
      { kind: 'list', items: ['One', 'Two'] },
      { kind: 'heading', level: 3, text: 'Small' },
      { kind: 'paragraph', text: 'End.' },
    ]);
    expect(legalTitle(blocks)).toBe('Terms');
  });

  it('Windows line endings and Arabic text', () => {
    expect(parseLegalMarkdown('# سياسة الخصوصية\r\n\r\n- اسمك\r\n')).toEqual([
      { kind: 'heading', level: 1, text: 'سياسة الخصوصية' },
      { kind: 'list', items: ['اسمك'] },
    ]);
  });

  it('a comparison sign in text is allowed', () => {
    expect(parseLegalMarkdown('Ages < 18 and 3 > 2.')).toEqual([{ kind: 'paragraph', text: 'Ages < 18 and 3 > 2.' }]);
  });

  it('raw HTML fails the build', () => {
    for (const source of [
      '# T\n\n<script>alert(1)</script>',
      'Text with <b>bold</b>.',
      '<!-- hidden -->',
      '- item <img src=x onerror=alert(1)>',
      '<?xml version="1.0"?>',
      'a </p> b',
    ]) {
      expect(() => parseLegalMarkdown(source), source).toThrow(LegalSourceError);
    }
  });

  it('Markdown it does not render fails the build instead of showing as text', () => {
    for (const source of ['[link](https://example.test)', '**bold**', '`code`', '> quote', '```\ncode\n```', '1. first', '| a | b |', '#### deep', '* star item', '![x](y.png)']) {
      expect(() => parseLegalMarkdown(source), source).toThrow(LegalSourceError);
    }
  });

  it('a page without a title fails the build', () => {
    expect(() => legalTitle(parseLegalMarkdown('Just text.'))).toThrow(LegalSourceError);
  });
});

describe('the app texts (apps/mobile/assets/legal, read at build)', () => {
  it('terms and privacy only', () => {
    expect(LEGAL_KINDS).toEqual(['terms', 'privacy']);
  });

  for (const kind of LEGAL_KINDS) {
    for (const locale of ['en', 'ar'] as const) {
      it(`${kind} in ${locale} parses and has a title`, () => {
        const blocks = parseLegalMarkdown(readLegalSource(kind, locale));
        expect(legalTitle(blocks).length).toBeGreaterThan(0);
        expect(blocks.length).toBeGreaterThan(3);
      });
    }
  }
});
