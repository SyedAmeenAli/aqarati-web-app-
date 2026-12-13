'use client';

import { useSearchParams } from 'next/navigation';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { call } from '../../api/client';
import { ApiError } from '../../api/errors';
import type { components } from '../../api/generated/openapi';
import { EmptyState } from '../../components/public/EmptyState';
import { PropertyCard } from '../../components/public/PropertyCard';
import { Icon } from '../../components/shell/Icon';
import { formatCount } from '../../lib/format';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import type { PublicConfig } from '../../lib/public-config';
import { LoadMoreControl } from '../professionals/LoadMoreControl';
import { LatestRequest, type Page } from '../professionals/pager';
import { useFocusNewRows, usePager } from '../professionals/use-pager';
import { apiSearchQuery, omit, parseSearch, RESULTS_PAGE, searchHref, type PropertySearch } from './search';
import { usePropertyApi } from './use-property-api';

// The map code (and the Maps script) is its own chunk, fetched only when the map is shown.
const ResultsMap = lazy(() => import('./ResultsMap').then((module) => ({ default: module.ResultsMap })));

type Item = components['schemas']['PropertyListItem'];
/** The results shown: the server's first page, or the pins of a map box read in the browser. */
type Area = { bbox: string | undefined; items: Item[]; nextCursor: string | null; truncated: boolean };

/** The search in the address bar now (the map and the view switch change it without a page load). */
const currentSearch = (): PropertySearch => parseSearch(Object.fromEntries(new URLSearchParams(window.location.search))).search;

/** 429: the API's wait in seconds (undefined without Retry-After); null for any other failure. */
const limitOf = (error: unknown): { seconds?: number } | null => (error instanceof ApiError && error.status === 429 ? { seconds: error.retryAfterSeconds } : null);

/**
 * The results of a search: the first page from the server, "load more" with the cursor the API gave (an anonymous
 * call from the browser), and with a Maps key the map, side by side from 1024 px and behind a list / map switch below
 * that. Moving the map puts its box in the URL (a new history entry) and reads that area's pins; the back button
 * brings the previous box back. The list is always there and works without the map.
 */
export function PropertyResults({
  locale,
  search,
  first,
  nextCursor,
  truncated,
  config,
  maps,
  texts,
  cardTexts,
  resetHref,
}: {
  locale: Locale;
  /** The clean search the server read. */
  search: PropertySearch;
  first: Item[];
  nextCursor: string | null;
  truncated: boolean;
  config: PublicConfig;
  /** The browser Maps key and Map ID, or null for no map. */
  maps: { apiKey: string; mapId: string | null } | null;
  texts: Messages['results'];
  cardTexts: Messages['cards'];
  resetHref: string;
}) {
  const api = usePropertyApi(config, locale);
  const params = useSearchParams();
  const url = useMemo(() => parseSearch(Object.fromEntries(params)).search, [params]);
  const view = url.view ?? 'list';
  const filters = useMemo(() => omit(search, ['bbox', 'cursor', 'view']), [search]);

  const initial = useMemo<Area>(() => ({ bbox: search.bbox, items: first, nextCursor, truncated }), [search.bbox, first, nextCursor, truncated]);
  /** The last map area read in the browser. */
  const [fetched, setFetched] = useState<Area | null>(null);
  /** The box whose read failed ('' for none). */
  const [failedFor, setFailedFor] = useState<string | null>(null);
  /** 429: the API's wait in seconds (undefined without Retry-After), or null when not limited. */
  const [limited, setLimited] = useState<{ seconds?: number } | null>(null);
  const latest = useRef(new LatestRequest());
  // The URL's box is the server's: its page. Otherwise the area read for it, or what was shown until it arrives.
  const area = url.bbox === initial.bbox ? initial : (fetched ?? initial);
  const areaState = !api || url.bbox === area.bbox ? 'idle' : failedFor === (url.bbox ?? '') ? 'failed' : 'loading';

  // The box in the URL changed (the map moved, the back button): read that area.
  useEffect(() => {
    const requests = latest.current;
    if (url.bbox === initial.bbox || url.bbox === fetched?.bbox || !api) {
      requests.cancel();
      return;
    }
    const token = requests.begin();
    const query = url.bbox ? apiSearchQuery({ ...filters, bbox: url.bbox }) : apiSearchQuery(filters, { limit: RESULTS_PAGE });
    call(api.GET('/properties', { params: { query } })).then(
      (page) => {
        if (!requests.isCurrent(token)) return;
        setFetched({ bbox: url.bbox, items: page.items, nextCursor: url.bbox ? null : page.next_cursor, truncated: page.truncated });
        setFailedFor(null);
        setLimited(null);
      },
      (error: unknown) => {
        if (!requests.isCurrent(token)) return;
        setFailedFor(url.bbox ?? '');
        setLimited(limitOf(error));
      },
    );
  }, [url.bbox, initial.bbox, fetched?.bbox, api, filters]);
  useEffect(() => {
    const requests = latest.current;
    return () => requests.cancel();
  }, []);

  // A map area holds every pin at once: "load more" shows the next 25 of them. Otherwise it reads the next page.
  const local = area.bbox !== undefined;
  const load = useCallback(
    async (cursor: string): Promise<Page<Item>> => {
      if (local) {
        const start = Number(cursor);
        const end = start + RESULTS_PAGE;
        return { items: area.items.slice(start, end), next_cursor: end < area.items.length ? String(end) : null };
      }
      if (!api) return { items: [], next_cursor: null };
      try {
        const page = await call(api.GET('/properties', { params: { query: apiSearchQuery(filters, { cursor, limit: RESULTS_PAGE }) } }));
        setLimited(null);
        return page;
      } catch (error) {
        setLimited(limitOf(error));
        throw error;
      }
    },
    [local, area, api, filters],
  );
  const pager = usePager<Item>({
    items: local ? area.items.slice(0, RESULTS_PAGE) : area.items,
    nextCursor: local ? (area.items.length > RESULTS_PAGE ? String(RESULTS_PAGE) : null) : area.nextCursor,
    load: local || api ? load : null,
    id: (item) => item.id,
    resetKey: 'results',
  });
  const { listRef, mark } = useFocusNewRows(pager.items.length, pager.loading);

  const push = (next: PropertySearch) => window.history.pushState(null, '', searchHref(locale, next));
  const onMove = useCallback((bbox: string) => window.history.pushState(null, '', searchHref(locale, { ...currentSearch(), bbox, cursor: undefined })), [locale]);
  const limitText = limited
    ? limited.seconds !== undefined && limited.seconds > 0
      ? texts.rateLimited.replace('{seconds}', formatCount(limited.seconds, locale))
      : texts.rateLimitedSoon
    : null;
  const showMap = Boolean(maps && api && view === 'map');
  const views: ['list' | 'map', string, string][] = [
    ['list', texts.viewList, 'grid'],
    ['map', texts.viewMap, 'pin'],
  ];

  return (
    <div className={`results${showMap ? ' results--with-map' : ''} results--${view}`}>
      {maps && api ? (
        <div className="view-switch results__switch" role="group" aria-label={texts.viewLabel}>
          {views.map(([name, label, icon]) => (
            <button
              key={name}
              type="button"
              className="view-switch__button"
              aria-pressed={view === name}
              onClick={() => push({ ...currentSearch(), view: name === 'map' ? 'map' : undefined })}
            >
              <Icon name={icon} />
              {label}
            </button>
          ))}
        </div>
      ) : null}
      <div className="results__list">
        {area.bbox ? (
          <p className="results__area">
            <a href={searchHref(locale, { ...url, bbox: undefined, cursor: undefined })}>{texts.clearArea}</a>
          </p>
        ) : null}
        {area.truncated ? <p className="hint">{texts.mapTruncated}</p> : null}
        <p role="status" className="results__status">
          {areaState === 'loading' ? texts.mapUpdating : areaState === 'failed' ? (limitText ?? texts.mapUpdateError) : ''}
        </p>
        {pager.items.length === 0 ? (
          <EmptyState title={texts.emptyTitle} body={texts.emptyBody} action={<a href={resetHref}>{texts.reset}</a>} />
        ) : (
          <ul ref={listRef} className="card-grid results__cards">
            {pager.items.map((item) => (
              <li key={item.id}>
                <PropertyCard item={item} locale={locale} texts={cardTexts} />
              </li>
            ))}
          </ul>
        )}
        <LoadMoreControl
          hasMore={pager.nextCursor !== null}
          loading={pager.loading}
          failed={pager.failed}
          onMore={() => {
            mark();
            void pager.more();
          }}
          texts={{ ...texts, loadError: limitText ?? texts.loadError }}
        />
      </div>
      {showMap && maps ? (
        <div className="results__map">
          <Suspense fallback={null}>
            <ResultsMap apiKey={maps.apiKey} mapId={maps.mapId} locale={locale} items={local ? area.items : pager.items} bbox={url.bbox} onMove={onMove} texts={texts} cardTexts={cardTexts} />
          </Suspense>
        </div>
      ) : null}
    </div>
  );
}
