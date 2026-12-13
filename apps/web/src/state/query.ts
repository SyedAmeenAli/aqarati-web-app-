// The query cache of the session pages (architecture 128.1): lists and details keyed by module + filters, 60 s fresh,
// then fetched again. Held in memory only: never persisted, emptied on every sign-out. Retries: the API wrapper
// already retries a GET with backoff after a network error or a 503 (128.2), so the cache adds none of its own.
import { environmentManager, QueryClient } from '@tanstack/react-query';
import { registerSignOutCleanup } from './session-cleanup';

export const FRESH_MS = 60_000;

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: FRESH_MS, retry: false },
      mutations: { retry: false },
    },
  });
}

let client: QueryClient | undefined;

/** The page's one cache, emptied by every sign-out (src/state/session-cleanup.ts). On the server: a new one each time. */
export function pageQueryClient(): QueryClient {
  if (environmentManager.isServer()) return createQueryClient();
  if (!client) {
    const created = createQueryClient();
    registerSignOutCleanup(async () => {
      // An answer still on its way would put the data back: cancelled first.
      await created.cancelQueries();
      created.clear();
    });
    client = created;
  }
  return client;
}

/** Keys: module first, then its filters. */
export const queryKeys = {
  appConfig: ['app', 'config'] as const,
  latestListings: ['properties', 'latest'] as const,
  activity: (tab: string) => ['activity', tab] as const,
  notifications: ['notifications', 'list'] as const,
  unread: ['notifications', 'unread'] as const,
  preferences: ['notifications', 'preferences'] as const,
  chatList: ['chat', 'list'] as const,
  chatMessages: (id: string) => ['chat', 'messages', id] as const,
  /** The caller's own listings (W6): every chip has its own list. */
  myListings: (filter: string) => ['properties', 'mine', filter] as const,
  myListingsAll: ['properties', 'mine'] as const,
  /** One of the caller's listings with its owner view. */
  ownListing: (id: string) => ['properties', 'own', id] as const,
  availability: (id: string, from: string) => ['properties', 'availability', id, from] as const,
  availabilityAll: (id: string) => ['properties', 'availability', id] as const,
  hostRequests: ['viewings', 'host', 'requested'] as const,
  /** A listing's free times for a buyer (Book a viewing), per week. */
  bookingSlots: (id: string, from: string) => ['properties', 'booking', id, from] as const,
  bookingSlotsAll: (id: string) => ['properties', 'booking', id] as const,
  /** One viewing of the caller (`/<l>/viewings/[id]`). */
  viewing: (id: string) => ['viewings', 'one', id] as const,
  /** One booking of the caller (`/<l>/bookings/[id]`), found in its lists. */
  booking: (id: string) => ['bookings', 'one', id] as const,
  /** One engagement of the caller (`/<l>/engagements/[id]`). */
  engagement: (id: string) => ['engagements', 'one', id] as const,
  /** One review of the caller (`/<l>/reviews/[id]`). */
  review: (id: string) => ['reviews', 'one', id] as const,
  /** The caller's reviews, read in full (bounded): own rows, "already reviewed". */
  myReviews: ['reviews', 'mine'] as const,
  serviceCategories: ['maintenance', 'categories'] as const,
};
