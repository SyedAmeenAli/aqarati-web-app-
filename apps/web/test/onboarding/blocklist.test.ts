import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { blocklistFileName, publishBlocklist } from '../../scripts/password-blocklist.mjs';
import { isCommonPassword, loadBlocklist, parseBlocklist } from '../../src/features/onboarding/blocklist';

describe('the common-password list in the browser', () => {
  it('compares trimmed and lower-cased, as the mobile checker does', () => {
    const list = parseBlocklist('password\nqwerty123\n\n  Harbour2026  \n');
    expect(list.size).toBe(3);
    expect(isCommonPassword(list, 'Password')).toBe(true);
    expect(isCommonPassword(list, ' QWERTY123 ')).toBe(true);
    expect(isCommonPassword(list, 'harbour2026')).toBe(true);
    expect(isCommonPassword(list, 'Harbour2027')).toBe(false);
  });

  it('is fetched once from the hashed path, only when asked for; a failed fetch is tried again next time', async () => {
    const fetch = vi
      .fn<(url: string) => Promise<Response>>()
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValue(new Response('password1\n'));
    const load = loadBlocklist.bind(null, fetch, '/password-blocklist/common-passwords.0123456789abcdef.txt');
    expect(fetch).not.toHaveBeenCalled();
    await expect(load()).rejects.toThrow();
    const list = await load();
    expect(list.has('password1')).toBe(true);
    expect(await load()).toBe(list);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenLastCalledWith('/password-blocklist/common-passwords.0123456789abcdef.txt');
  });

  it('no configured path is an error, never the page HTML read as a list', async () => {
    const fetch = vi.fn(async () => new Response('<html>'));
    await expect(loadBlocklist(fetch, '')).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('a 404 is an error, never an empty list', async () => {
    const fetch = vi.fn(async () => new Response('missing', { status: 404 }));
    await expect(loadBlocklist(fetch, '/password-blocklist/common-passwords.fedcba9876543210.txt')).rejects.toThrow();
  });
});

describe('scripts/password-blocklist.mjs', () => {
  let dir: string | undefined;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    dir = undefined;
  });

  it('names the copy by the content hash and publishes only the current copy', () => {
    dir = mkdtempSync(join(tmpdir(), 'blocklist-'));
    const source = join(dir, 'common-passwords.txt');
    const publicDir = join(dir, 'public');
    writeFileSync(source, 'password\n123456\n');
    const hash = createHash('sha256').update('password\n123456\n').digest('hex').slice(0, 16);
    expect(blocklistFileName(source)).toBe(`common-passwords.${hash}.txt`);

    mkdirSync(join(publicDir, 'password-blocklist'), { recursive: true });
    writeFileSync(join(publicDir, 'password-blocklist', 'common-passwords.0000000000000000.txt'), 'old');
    expect(publishBlocklist(source, publicDir)).toBe(`/password-blocklist/common-passwords.${hash}.txt`);
    expect(readdirSync(join(publicDir, 'password-blocklist'))).toEqual([`common-passwords.${hash}.txt`]);
    expect(readFileSync(join(publicDir, 'password-blocklist', `common-passwords.${hash}.txt`), 'utf8')).toBe('password\n123456\n');
  });

  it('the real list has the 10,000 entries of packages/password-blocklist', () => {
    const text = readFileSync(join(import.meta.dirname, '../../../../packages/password-blocklist/assets/common-passwords.txt'), 'utf8');
    expect(parseBlocklist(text).size).toBe(10_000);
  });
});
