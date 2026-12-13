'use client';

import { lazy, Suspense, useCallback, useState } from 'react';
import { OrgCard } from '../../components/public/OrgCard';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import { directoryEntry, loadDirectoryPage, type DirectoryEntry, type DirectorySource } from '../../components/public/directory/directory-source';
import { LoadMoreControl } from './LoadMoreControl';
import { useFocusNewRows, usePager, usePublicApi } from './use-pager';

// The map code (and the Maps script) is its own chunk, fetched only when the visitor opens the map view.
const DirectoryMap = lazy(() => import('./DirectoryMap').then((module) => ({ default: module.DirectoryMap })));

type View = 'grid' | 'list' | 'map';

const entryId = (entry: DirectoryEntry) => entry.id;

/** The texts of the view switch, "load more" and the map view. */
export type DirectoryTexts = Pick<
  Messages['professionals'],
  'viewLabel' | 'viewGrid' | 'viewList' | 'viewMap' | 'loadMore' | 'loading' | 'loadError' | 'retry' | 'mapLabel' | 'mapError' | 'mapListTitle' | 'mapListEmpty' | 'mapUpdateError' | 'mapMore'
>;

/**
 * The results of a directory page (firms, the providers of a maintenance category or the Aqarati Brokers): the first
 * page from the server (as entries built on the server, so the page carries no raw API card), "load more" with the cursor the API gave, a grid or (from 600 px up) a list, and, when the
 * server has a Maps key, a map view. A new filter or tab is a new page (resetKey), so rows of two queries are never
 * mixed.
 */
export function DirectoryResults({
  locale,
  source,
  first,
  nextCursor,
  config,
  mapsKey,
  mediaOrigin,
  texts,
  cardTexts,
  resetKey,
}: {
  locale: Locale;
  source: DirectorySource;
  first: DirectoryEntry[];
  nextCursor: string | null;
  config: { apiBaseUrl: string | null; buildId: string };
  /** The browser Maps key, or null for no map view. */
  mapsKey: string | null;
  mediaOrigin: string | null;
  texts: DirectoryTexts;
  cardTexts: Messages['cards'];
  resetKey: string;
}) {
  const [view, setView] = useState<View>('grid');
  const api = usePublicApi(config, locale);
  const load = useCallback(
    async (cursor: string) => {
      if (!api) return { items: [], next_cursor: null };
      const page = await loadDirectoryPage(api, source, { cursor, limit: first.length || undefined });
      return { items: page.items.map((card) => directoryEntry(source, card, locale, mediaOrigin)), next_cursor: page.next_cursor };
    },
    [api, source, first.length, locale, mediaOrigin],
  );
  const pager = usePager<DirectoryEntry>({ items: first, nextCursor, load: api ? load : null, id: entryId, resetKey });
  const { listRef, mark } = useFocusNewRows(pager.items.length, pager.loading);
  const entries = pager.items;
  const views: [View, string][] = [
    ['grid', texts.viewGrid],
    ['list', texts.viewList],
    ...(mapsKey && api ? ([['map', texts.viewMap]] as [View, string][]) : []),
  ];
  return (
    <>
      <div className="view-switch" role="group" aria-label={texts.viewLabel}>
        {views.map(([name, label]) => (
          <button key={name} type="button" className={`view-switch__button view-switch__button--${name}`} aria-pressed={view === name} onClick={() => setView(name)}>
            {label}
          </button>
        ))}
      </div>
      {view === 'map' && mapsKey ? (
        <Suspense fallback={null}>
          <DirectoryMap apiKey={mapsKey} locale={locale} source={source} config={config} mediaOrigin={mediaOrigin} texts={texts} fallback={entries} />
        </Suspense>
      ) : (
        <>
          <ul ref={listRef} className={`card-grid professionals-grid card-grid--${view} professionals-grid--n${Math.min(entries.length, 3)}`}>
            {entries.map((entry) => (
              <li key={entry.id}>
                <OrgCard item={entry.item} locale={locale} texts={cardTexts} />
              </li>
            ))}
          </ul>
          <LoadMoreControl
            hasMore={pager.nextCursor !== null}
            loading={pager.loading}
            failed={pager.failed}
            onMore={() => {
              mark();
              void pager.more();
            }}
            texts={texts}
          />
        </>
      )}
    </>
  );
}
