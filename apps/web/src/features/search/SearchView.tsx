'use client';

import { useEffect, useState } from 'react';
import { call, createApiClient, type ApiClient } from '../../api/client';
import type { components } from '../../api/generated/openapi';
import { OrgCard } from '../../components/public/OrgCard';
import { PropertyCard } from '../../components/public/PropertyCard';
import { formatCount } from '../../lib/format';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import type { PublicConfig } from '../../lib/public-config';
import { searchItemHref, seeAllHref } from './links';
import { parseTypes, professionalLine, queryState, SEARCH_MAX_LENGTH, SEARCH_TYPES, searchFailure, type SearchFailure, type SearchType } from './search';

type SearchResults = components['schemas']['SearchResults'];

type View =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'results'; q: string; results: SearchResults }
  | { kind: 'failed'; failure: SearchFailure };

type Outcome = { key: string; view: View };

/**
 * The API client of this visitor: signed in, the user's (Bearer ID token); signed out, the public one with App Check
 * when it is on. The session code (Firebase SDK) is its own chunk, loaded only here.
 */
async function apiFor(config: PublicConfig, locale: Locale): Promise<ApiClient | null> {
  if (!config.apiBaseUrl) return null;
  if (!config.firebase) return createApiClient({ baseUrl: config.apiBaseUrl, locale, buildId: config.buildId });
  const { storeFor } = await import('../../state/session');
  const store = storeFor(config, locale);
  store.start();
  await new Promise<void>((resolve) => {
    const settled = () => store.getState().status !== 'loading';
    if (settled()) return resolve();
    const stop = store.subscribe(() => {
      if (!settled()) return;
      stop();
      resolve();
    });
  });
  return store.getState().status === 'signedIn' ? store.api : store.publicApi;
}

function fill(text: string, values: Record<string, string>) {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
}

/**
 * Global search (GET /search from the browser): the words and types come from the URL, so the page HTML is the same
 * for every search. One section per group the API returns, with every item it sent and See all into that directory.
 */
export function SearchView({
  locale,
  texts: t,
  cards,
  config,
}: {
  locale: Locale;
  texts: Messages['search'];
  cards: Messages['cards'];
  config: PublicConfig;
}) {
  /** q and types of the page URL (null until read in the browser); the field may hold newer, unsent words. */
  const [location, setLocation] = useState<{ q: string; types: string | null } | null>(null);
  const [field, setField] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [run, setRun] = useState(0);

  useEffect(() => {
    const read = () => {
      const params = new URLSearchParams(window.location.search);
      setLocation({ q: params.get('q') ?? '', types: params.get('types') });
      setField(params.get('q') ?? '');
    };
    read();
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, []);

  const state = queryState(location?.q ?? null);
  const askedTypes = parseTypes(location?.types ?? null);
  const q = state.kind === 'ok' ? state.q : null;
  const typesKey = askedTypes?.join(',') ?? '';
  const key = `${run}|${q}|${typesKey}`;

  useEffect(() => {
    if (q === null) return;
    let live = true;
    apiFor(config, locale)
      .then((api) => {
        if (!api) throw new Error('search: no API configured');
        return call(api.GET('/search', { params: { query: { q, types: typesKey ? (typesKey.split(',') as SearchType[]) : undefined } } }));
      })
      .then(
        (results) => live && setOutcome({ key, view: { kind: 'results', q, results } }),
        (error: unknown) => live && setOutcome({ key, view: { kind: 'failed', failure: searchFailure(error) } }),
      );
    return () => {
      live = false;
    };
  }, [config, locale, q, typesKey, key]);

  // Only the answer to the current words counts: an older one is never shown.
  const view: View =
    state.kind === 'empty'
      ? { kind: 'idle' }
      : state.kind === 'tooShort'
        ? { kind: 'failed', failure: state }
        : outcome?.key === key
          ? outcome.view
          : { kind: 'loading' };

  return (
    <>
      <form className="search-page__form" role="search" action={`/${locale}/search`} method="get">
        <label className="visually-hidden" htmlFor="search-page-field">
          {t.field}
        </label>
        <input
          id="search-page-field"
          data-search-primary=""
          type="search"
          name="q"
          maxLength={SEARCH_MAX_LENGTH}
          placeholder={t.placeholder}
          value={field}
          onChange={(event) => setField(event.target.value)}
        />
        {askedTypes ? <input type="hidden" name="types" value={askedTypes.join(',')} /> : null}
        <button type="submit" className="button">
          {t.button}
        </button>
      </form>
      <SearchState view={view} locale={locale} t={t} cards={cards} onRetry={() => setRun((n) => n + 1)} />
    </>
  );
}

function SearchState({
  view,
  locale,
  t,
  cards,
  onRetry,
}: {
  view: View;
  locale: Locale;
  t: Messages['search'];
  cards: Messages['cards'];
  onRetry: () => void;
}) {
  switch (view.kind) {
    case 'idle':
      return <p className="hint">{t.prompt}</p>;
    case 'loading':
      return (
        <p className="hint" role="status">
          {t.loading}
        </p>
      );
    case 'failed': {
      const { failure } = view;
      if (failure.kind === 'tooShort') {
        return (
          <p className="notice" role="status">
            {fill(t.tooShort, { min: formatCount(failure.min, locale) })}
          </p>
        );
      }
      if (failure.kind === 'rateLimited') {
        return (
          <p className="notice notice--error" role="alert">
            {failure.seconds === undefined ? t.rateLimitedSoon : fill(t.rateLimited, { seconds: formatCount(failure.seconds, locale) })}
          </p>
        );
      }
      return (
        <div className="notice notice--error" role="alert">
          <p>{t.error}</p>
          {failure.requestId ? (
            <p className="hint">
              {t.requestId}: <span dir="ltr">{failure.requestId}</span>
            </p>
          ) : null}
          <button type="button" className="button button--secondary" onClick={onRetry}>
            {t.retry}
          </button>
        </div>
      );
    }
    case 'results':
      return <Groups q={view.q} results={view.results} locale={locale} t={t} cards={cards} />;
  }
}

function Groups({ q, results, locale, t, cards }: { q: string; results: SearchResults; locale: Locale; t: Messages['search']; cards: Messages['cards'] }) {
  const shown = SEARCH_TYPES.filter((type) => (results[type]?.total ?? 0) > 0);
  if (shown.length === 0) {
    return (
      <p className="empty-state" role="status">
        {fill(t.noResults, { query: q })}
      </p>
    );
  }
  const titles: Record<SearchType, string> = { properties: t.properties, professionals: t.companies, providers: t.providers };
  return (
    <div className="search-groups">
      {shown.map((type) => {
        const titleId = `search-group-${type}`;
        const total = results[type]!.total;
        return (
          <section key={type} className="search-group" aria-labelledby={titleId}>
            <div className="search-group__head">
              <h2 id={titleId}>{titles[type]}</h2>
              <a href={seeAllHref(locale, type, q)}>{fill(t.seeAll, { count: formatCount(total, locale) })}</a>
            </div>
            <ul className="card-grid">
              {type === 'properties'
                ? results.properties!.items.map((item) => (
                    <li key={item.id}>
                      <PropertyCard item={item} locale={locale} texts={cards} />
                    </li>
                  ))
                : type === 'professionals'
                  ? results.professionals!.items.map((item) => (
                      <li key={item.id}>
                        <OrgCard
                          locale={locale}
                          texts={cards}
                          item={{
                            id: item.id,
                            name: item.name,
                            href: searchItemHref(locale, 'professionals', item),
                            logoUrl: item.logo_url,
                            line: professionalLine(item.type, t),
                            rating: item.rating_avg,
                            reviewCount: item.rating_count,
                            verified: false,
                          }}
                        />
                      </li>
                    ))
                  : results.providers!.items.map((item) => (
                      <li key={item.id}>
                        <OrgCard
                          locale={locale}
                          texts={cards}
                          item={{
                            id: item.id,
                            name: item.name,
                            href: searchItemHref(locale, 'providers', item),
                            logoUrl: item.logo_url,
                            line: t.provider,
                            rating: item.rating_avg,
                            reviewCount: item.rating_count,
                            verified: false,
                          }}
                        />
                      </li>
                    ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
