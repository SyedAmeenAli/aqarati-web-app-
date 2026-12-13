// A booking, an engagement or a review has no read by id in the contract: its page finds it in the caller's own lists
// (as the app's repositories do), page after page, up to a bound so a link to an unknown id never reads forever.
// Pages ask for the largest page size the list allows.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether an id from a link is a UUID: anything else never reaches the API. */
export function isUuid(value: string): boolean {
  return UUID.test(value);
}

/** The item with this id in the pages `read` answers (cursor null first), or null after the last page or `maxPages`. */
export async function findInPages<T extends { id: string }>(
  read: (cursor: string | null) => Promise<{ items: T[]; next_cursor: string | null }>,
  id: string,
  maxPages: number,
): Promise<T | null> {
  const wanted = id.toLowerCase();
  let cursor: string | null = null;
  for (let page = 0; page < maxPages; page++) {
    const answer = await read(cursor);
    const found = answer.items.find((item) => item.id.toLowerCase() === wanted);
    if (found) return found;
    if (answer.next_cursor === null) return null;
    cursor = answer.next_cursor;
  }
  return null;
}
