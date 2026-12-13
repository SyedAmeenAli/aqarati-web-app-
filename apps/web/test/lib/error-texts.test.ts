import { describe, expect, it } from 'vitest';
import { ERROR_TEXTS, requestIdOf } from '../../src/lib/error-texts';
import { messages } from '../../src/lib/messages';

describe('error page texts', () => {
  it('are the same as in the message files', () => {
    expect(ERROR_TEXTS.en).toEqual(messages('en').errorPage);
    expect(ERROR_TEXTS.ar).toEqual(messages('ar').errorPage);
  });
});

describe('requestIdOf', () => {
  it('reads the request id of a renderer failure only', () => {
    expect(requestIdOf('renderer:0192f3a1-7b2c-7d4e-9f10-000000000101')).toBe('0192f3a1-7b2c-7d4e-9f10-000000000101');
    expect(requestIdOf('1234567')).toBeNull();
    expect(requestIdOf(undefined)).toBeNull();
    expect(requestIdOf('renderer:<script>')).toBeNull();
  });
});
