import type { ApiClient } from '../../api/client';
import { call } from '../../api/client';
import { queryKeys } from '../../state/query';

/** The header bell's count is asked for every 60 s while the tab is visible (architecture 128.1). */
export const UNREAD_POLL_MS = 60_000;

/**
 * The unread count: one unread item is enough, unread_count is the total. Not polled while the tab is hidden
 * (TanStack's focus manager follows document visibility); asked again when the tab is visible again. Web push (T329)
 * refreshes it by invalidating queryKeys.unread.
 */
export function unreadQuery(api: ApiClient) {
  return {
    queryKey: queryKeys.unread,
    queryFn: async () => (await call(api.GET('/notifications', { params: { query: { unread: true, limit: 1 } } }))).unread_count,
    refetchInterval: UNREAD_POLL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  } as const;
}
