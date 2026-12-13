/**
 * Links between pages of a server-rendered list: the next page is ?cursor=<next_cursor> on the same path with the
 * same filters. Plain links, so they work without JavaScript and each page has its own URL.
 */
export function Pagination({
  path,
  query,
  nextCursor,
  previousHref,
  texts,
}: {
  path: string;
  query: Record<string, string | undefined>;
  nextCursor: string | null;
  previousHref?: string;
  texts: { pagination: string; previous: string; next: string };
}) {
  if (!nextCursor && !previousHref) return null;
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) if (value !== undefined && name !== 'cursor') params.set(name, value);
  if (nextCursor) params.set('cursor', nextCursor);
  return (
    <nav className="pagination" aria-label={texts.pagination}>
      <ul>
        {previousHref ? (
          <li>
            <a href={previousHref} rel="prev">
              {texts.previous}
            </a>
          </li>
        ) : null}
        {nextCursor ? (
          <li>
            <a href={`${path}?${params}`} rel="next">
              {texts.next}
            </a>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}
