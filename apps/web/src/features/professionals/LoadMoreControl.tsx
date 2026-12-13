/**
 * The "Load more" button of a cursor list and its status line. While a request runs the button is disabled
 * (aria-disabled keeps the focus on it); after a failure it says so and offers a retry.
 */
export function LoadMoreControl({
  hasMore,
  loading,
  failed,
  onMore,
  texts,
}: {
  hasMore: boolean;
  loading: boolean;
  failed: boolean;
  onMore: () => void;
  texts: { loadMore: string; loading: string; loadError: string; retry: string };
}) {
  return (
    <div className="load-more">
      <p role="status" className="load-more__status">
        {loading ? texts.loading : failed ? texts.loadError : ''}
      </p>
      {hasMore ? (
        <button type="button" className="button button--secondary" aria-disabled={loading} onClick={() => !loading && onMore()}>
          {failed ? texts.retry : texts.loadMore}
        </button>
      ) : null}
    </div>
  );
}
