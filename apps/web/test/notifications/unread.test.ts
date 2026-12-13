import { environmentManager, focusManager, QueryObserver } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApiClient } from '../../src/api/client';
import { UNREAD_POLL_MS, unreadQuery } from '../../src/features/notifications/unread';
import { createQueryClient } from '../../src/state/query';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function setup() {
  let unread = 2;
  const seen: Request[] = [];
  const fetch = vi.fn(async (request: Request) => {
    seen.push(request);
    return json(200, { items: [], next_cursor: null, unread_count: unread });
  });
  const api = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    locale: 'en',
    buildId: 'b1',
    fetch,
    retryDelaysMs: [],
    session: { idToken: async () => 'token-1', refreshIdToken: async () => 'token-2' },
  });
  const client = createQueryClient();
  // As QueryClientProvider does: the cache follows focus (visibility) and the network.
  client.mount();
  const observer = new QueryObserver(client, unreadQuery(api));
  const values: number[] = [];
  const unsubscribeObserver = observer.subscribe((result) => {
    if (result.data !== undefined) values.push(result.data);
  });
  const unsubscribe = () => {
    unsubscribeObserver();
    client.unmount();
  };
  return { seen, client, values, unsubscribe, setUnread: (n: number) => (unread = n) };
}

/** Lets the fetch promises of a poll settle. */
const settle = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

describe('unread count for the header bell', () => {
  // The browser's behaviour: TanStack never polls on a server, and Vitest runs in Node.
  beforeEach(() => {
    vi.useFakeTimers();
    environmentManager.setIsServer(() => false);
    focusManager.setFocused(true);
  });
  afterEach(() => {
    focusManager.setFocused(undefined);
    environmentManager.setIsServer(() => typeof window === 'undefined');
    vi.useRealTimers();
  });

  it('asks for unread notifications only, one item, and reads unread_count', async () => {
    const { seen, values, unsubscribe } = setup();
    await vi.advanceTimersByTimeAsync(0);
    await settle();
    expect(values.at(-1)).toBe(2);
    const url = new URL(seen[0]!.url);
    expect(url.pathname).toBe('/api/v1/notifications');
    expect(url.searchParams.get('unread')).toBe('true');
    expect(url.searchParams.get('limit')).toBe('1');
    unsubscribe();
  });

  it('polls every 60 s while the tab is visible', async () => {
    expect(UNREAD_POLL_MS).toBe(60_000);
    const { seen, values, unsubscribe, setUnread } = setup();
    await vi.advanceTimersByTimeAsync(0);
    expect(seen).toHaveLength(1);
    setUnread(5);
    await vi.advanceTimersByTimeAsync(59_999);
    expect(seen).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    await settle();
    expect(seen).toHaveLength(2);
    expect(values.at(-1)).toBe(5);
    unsubscribe();
  });

  it('pauses while the tab is hidden and asks again when it is visible', async () => {
    const { seen, unsubscribe } = setup();
    await vi.advanceTimersByTimeAsync(0);
    expect(seen).toHaveLength(1);
    focusManager.setFocused(false);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(seen).toHaveLength(1);
    focusManager.setFocused(true);
    await vi.advanceTimersByTimeAsync(0);
    await settle();
    expect(seen).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(seen).toHaveLength(3);
    unsubscribe();
  });
});
