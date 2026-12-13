'use client';

import { useEffect, useMemo, useReducer, useRef, type RefObject } from 'react';
import { createApiClient, type ApiClient } from '../../api/client';
import type { Locale } from '../../lib/locale';
import { CursorPager, type Page } from './pager';

/** The browser's public API client (no session: these are public reads), or null when the API is not configured. */
export function usePublicApi(config: { apiBaseUrl: string | null; buildId: string }, locale: Locale): ApiClient | null {
  return useMemo(() => (config.apiBaseUrl ? createApiClient({ baseUrl: config.apiBaseUrl, locale, buildId: config.buildId }) : null), [config.apiBaseUrl, config.buildId, locale]);
}

/**
 * A cursor list for a component: the pager of the first page, rebuilt (and the old one ignored) when resetKey
 * changes, ignored for good when the component goes away.
 */
export function usePager<T>({ items, nextCursor, load, id, resetKey }: { items: T[]; nextCursor: string | null; load: ((cursor: string) => Promise<Page<T>>) | null; id: (item: T) => string; resetKey: string }) {
  const [, changed] = useReducer((count: number) => count + 1, 0);
  // The first page is the server's: it belongs to resetKey, so a new key starts a new pager with the new page.
  /* eslint-disable react-hooks/exhaustive-deps */
  const pager = useMemo(
    () => new CursorPager<T>({ items, nextCursor: load ? nextCursor : null, load: load ?? (async () => ({ items: [], next_cursor: null })), id, onChange: changed }),
    [resetKey, load],
  );
  /* eslint-enable react-hooks/exhaustive-deps */
  useEffect(() => () => pager.dispose(), [pager]);
  return pager;
}

/**
 * Keyboard focus after "load more": when the last page arrives the button goes away and focus would fall to the
 * page. Then focus moves to the first new row (its first link). While the button stays, focus stays on it.
 * Put listRef on the list; call mark() just before asking for the next page.
 */
export function useFocusNewRows(count: number, loading: boolean): { listRef: RefObject<HTMLUListElement | null>; mark: () => void } {
  const listRef = useRef<HTMLUListElement | null>(null);
  const before = useRef<number | null>(null);
  useEffect(() => {
    const start = before.current;
    // Wait for the request to end; then the marker is spent, whether rows came (focus moves) or not (failed page, only
    // rows already shown), so a later change of the list can never take the focus.
    if (start === null || loading) return;
    before.current = null;
    if (count <= start) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    listRef.current?.children[start]?.querySelector<HTMLElement>('a, button')?.focus();
  }, [count, loading]);
  return { listRef, mark: () => void (before.current = count) };
}
