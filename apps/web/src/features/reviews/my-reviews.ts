// The caller's reviews, read in full up to a bound (as the app's MyReviewsIndex): whether a row of a public list is
// their own (no Report on it), whether a target already has their review (no Write a review), and the review page.
import { call, type ApiClient } from '../../api/client';
import { findInPages } from '../../lib/lookup';
import { LOOKUP_PAGE_SIZE, LOOKUP_PAGES, type MyReview } from './model';

function page(api: ApiClient, cursor: string | null) {
  return call(api.GET('/me/reviews', { params: { query: { limit: LOOKUP_PAGE_SIZE, ...(cursor ? { cursor } : {}) } } }));
}

export async function readMyReviews(api: ApiClient): Promise<MyReview[]> {
  const items: MyReview[] = [];
  let cursor: string | null = null;
  for (let read = 0; read < LOOKUP_PAGES; read++) {
    const answer = await page(api, cursor);
    items.push(...answer.items);
    if (answer.next_cursor === null) break;
    cursor = answer.next_cursor;
  }
  return items;
}

/** One review of the caller, or null when it is not theirs (or unknown). */
export function findMyReview(api: ApiClient, id: string): Promise<MyReview | null> {
  return findInPages((cursor) => page(api, cursor), id, LOOKUP_PAGES);
}
