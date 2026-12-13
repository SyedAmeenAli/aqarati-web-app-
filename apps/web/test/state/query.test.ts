import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { environmentManager } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { call, createApiClient } from '../../src/api/client';
import { ApiError } from '../../src/api/errors';
import { signOutCleanups } from '../../src/state/session-cleanup';
import { createQueryClient, FRESH_MS, pageQueryClient, queryKeys } from '../../src/state/query';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const failure = (status: number, code: string) => json(status, { error: { code, message: 'm', request_id: 'r', details: [] } });

function api(answers: (Response | 'drop')[]) {
  const fetch = vi.fn(async () => {
    const next = answers.shift() ?? json(200, { ok: true });
    if (next === 'drop') throw new TypeError('Failed to fetch');
    return next;
  });
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    locale: 'en',
    buildId: 'b1',
    fetch,
    retryDelaysMs: [500, 1500],
    sleep: async () => {},
    session: { idToken: async () => 'token-1', refreshIdToken: async () => 'token-2' },
  });
  return { client, fetch };
}

describe('the query cache (architecture 128.1, 128.2)', () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date('2026-12-04T08:00:00Z') }));
  afterEach(() => {
    vi.useRealTimers();
    environmentManager.setIsServer(() => typeof window === 'undefined');
  });

  it('keeps lists and details fresh for 60 s, then asks again', async () => {
    expect(FRESH_MS).toBe(60_000);
    const { client: apiClient, fetch } = api([]);
    const client = createQueryClient();
    const options = { queryKey: queryKeys.preferences, queryFn: () => call(apiClient.GET('/me/notification-preferences')) };
    await client.fetchQuery(options);
    await client.fetchQuery(options);
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + 59_000);
    await client.fetchQuery(options);
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + 2_000);
    await client.fetchQuery(options);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('keys queries by module and filters', () => {
    expect(queryKeys.activity('viewings')).toEqual(['activity', 'viewings']);
    expect(queryKeys.activity('reviews')).not.toEqual(queryKeys.activity('viewings'));
    expect(queryKeys.notifications).toEqual(['notifications', 'list']);
    expect(queryKeys.unread).toEqual(['notifications', 'unread']);
  });

  it('retries a GET only after a network error or a 503, with a wait between tries', async () => {
    const client = createQueryClient();
    for (const [first, retried] of [
      ['drop', true],
      [failure(503, 'DEPENDENCY_UNAVAILABLE'), true],
      [failure(500, 'INTERNAL'), false],
      [failure(400, 'VALIDATION_FAILED'), false],
      [failure(404, 'NOT_FOUND'), false],
      [failure(429, 'RATE_LIMITED'), false],
    ] as const) {
      const { client: apiClient, fetch } = api([first as Response | 'drop']);
      const result = await client
        .fetchQuery({ queryKey: ['retry', String(Math.random())], queryFn: () => call(apiClient.GET('/me/notification-preferences')) })
        .then(
          () => 'ok',
          (error: unknown) => (error instanceof ApiError ? `${error.kind} ${error.status}` : 'other'),
        );
      expect(fetch, String(first)).toHaveBeenCalledTimes(retried ? 2 : 1);
      expect(result).toBe(retried ? 'ok' : `response ${(first as Response).status}`);
    }
  });

  it('never retries a failed query a second time on top of the API wrapper', () => {
    expect(createQueryClient().getDefaultOptions().queries?.retry).toBe(false);
  });

  it('is never persisted: no persister package, no browser storage in the web code', () => {
    const manifest = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as Record<string, Record<string, string>>;
    const packages = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies });
    expect(packages.filter((name) => /persist/i.test(name))).toEqual([]);
    const sources = readdirSync(new URL('../../src', import.meta.url), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name) && !entry.parentPath.includes('generated'))
      .map((entry) => join(entry.parentPath, entry.name));
    // The storage notice's fixed "seen" flag is the one value in localStorage (decision #54).
    const offenders = sources.filter((file) => !file.endsWith(join('platform', 'notice-flag.ts')) && /persistQueryClient|createSyncStoragePersister|createAsyncStoragePersister|localStorage\./.test(readFileSync(file, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('a server render gets its own cache, never the page cache of another request', () => {
    expect(pageQueryClient()).not.toBe(pageQueryClient());
  });

  it('an answer still on its way during sign-out does not put the data back', async () => {
    // In the browser (Vitest runs in Node, which TanStack treats as a server).
    environmentManager.setIsServer(() => false);
    const client = pageQueryClient();
    let answer: (value: { items: never[] }) => void = () => {};
    const pending = client
      .fetchQuery({ queryKey: queryKeys.notifications, queryFn: () => new Promise<{ items: never[] }>((resolve) => (answer = resolve)) })
      .catch(() => 'cancelled');
    for (const cleanup of signOutCleanups()) await cleanup();
    answer({ items: [] });
    expect(await pending).toBe('cancelled');
    expect(client.getQueryData(queryKeys.notifications)).toBeUndefined();
    expect(client.getQueryCache().getAll()).toHaveLength(0);
  });

  it('is emptied on every sign-out', async () => {
    environmentManager.setIsServer(() => false);
    const client = pageQueryClient();
    client.setQueryData(queryKeys.preferences, { items: [] });
    expect(client.getQueryCache().getAll()).toHaveLength(1);
    for (const cleanup of signOutCleanups()) await cleanup();
    expect(client.getQueryCache().getAll()).toHaveLength(0);
    expect(pageQueryClient()).toBe(client);
  });
});
