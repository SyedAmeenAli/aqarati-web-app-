import { describe, expect, it } from 'vitest';
import { isCursor } from '../../src/features/professionals/directory';
import { profileCursorHref } from '../../src/features/professionals/routes';

describe('profile list links without the browser API', () => {
  const path = '/en/professionals/0192f3a1-7b2c-7d4e-9f10-000000000301/gulf-builders';

  it('points to the next page of one list and keeps the other list where it is', () => {
    expect(profileCursorHref(path, {}, 'projects', 'o12')).toBe(`${path}?projects_cursor=o12`);
    expect(profileCursorHref(path, { projects: 'o12' }, 'reviews', 'o10')).toBe(`${path}?projects_cursor=o12&reviews_cursor=o10`);
    expect(profileCursorHref(path, { projects: 'o12', reviews: 'o10' }, 'projects', 'o24')).toBe(`${path}?projects_cursor=o24&reviews_cursor=o10`);
  });

  it('accepts only cursor-shaped values', () => {
    expect(isCursor('o12')).toBe(true);
    for (const bad of ['', 'a b', 'x'.repeat(513), '<script>', 'a/b']) expect(isCursor(bad), bad).toBe(false);
  });
});
