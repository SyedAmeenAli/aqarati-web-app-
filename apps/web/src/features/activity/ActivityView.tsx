'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { useRef, useState, type KeyboardEvent } from 'react';
import { call, type ApiClient } from '../../api/client';
import type { components } from '../../api/generated/openapi';
import { formatDay, formatDayTime } from '../../lib/format';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import { queryKeys } from '../../state/query';
import { Icon } from '../../components/shell/Icon';
import { useSession } from '../../state/session';
import { visibleAfterReview } from '../reviews/model';
import { ACTIVITY_TABS, detailRoute, stateTone, type ActivityTab } from './model';

type Schemas = components['schemas'];
type Item = Schemas['Viewing'] | Schemas['Booking'] | Schemas['Engagement'] | Schemas['MyReview'];
type Page = { items: Item[]; next_cursor: string | null };

const PAGE_SIZE = 25;

/** One page of a tab's list: the caller's own side only (requester of viewings and bookings, client of engagements). */
async function fetchPage(api: ApiClient, tab: ActivityTab, cursor: string | null): Promise<Page> {
  const paging = { limit: PAGE_SIZE, ...(cursor ? { cursor } : {}) };
  switch (tab) {
    case 'viewings':
      return call(api.GET('/me/viewings', { params: { query: { ...paging, role: 'requester' } } }));
    case 'bookings':
      return call(api.GET('/me/bookings', { params: { query: { ...paging, as: 'requester' } } }));
    case 'engagements':
      return call(api.GET('/me/engagements', { params: { query: { ...paging, as: 'client' } } }));
    case 'reviews':
      return call(api.GET('/me/reviews', { params: { query: paging } }));
  }
}

type Texts = Messages['activity'];

const TAB_ICON: Record<ActivityTab, string> = { viewings: 'calendar', bookings: 'wrench', engagements: 'agent', reviews: 'star' };

function label(states: Record<string, string>, state: string, t: Texts): string {
  return Object.hasOwn(states, state) ? states[state]! : t.unknownState;
}

/** What one row shows: its title, one line, and the state chip. Names only: never a phone number. */
function rowOf(tab: ActivityTab, item: Item, t: Texts, locale: Locale): { title: string; line: string; state: string } {
  switch (tab) {
    case 'viewings': {
      const viewing = item as Schemas['Viewing'];
      return { title: viewing.property.title, line: formatDayTime(viewing.slot.starts_at, locale), state: label(t.viewingStates, viewing.state, t) };
    }
    case 'bookings': {
      const booking = item as Schemas['Booking'];
      const window = Object.hasOwn(t.windows, booking.preferred_window) ? t.windows[booking.preferred_window] : '';
      return { title: booking.provider.name, line: `${formatDay(`${booking.date}T08:00:00Z`, locale)} · ${window}`, state: label(t.bookingStates, booking.state, t) };
    }
    case 'engagements': {
      const engagement = item as Schemas['Engagement'];
      return { title: engagement.professional.name, line: formatDay(engagement.created_at, locale), state: label(t.engagementStates, engagement.state, t) };
    }
    case 'reviews': {
      const review = item as Schemas['MyReview'];
      return {
        title: t.about.replace('{name}', review.target.name),
        line: t.rating.replace('{stars}', new Intl.NumberFormat(locale === 'ar' ? 'ar-OM-u-nu-arab' : 'en').format(review.stars)),
        state: label(t.reviewStates, review.state, t),
      };
    }
  }
}

/** A review row (T324): "Visible after review" while it waits for a moderator, and Edit unless it was removed. */
function ReviewRowExtras({ review, t, locale }: { review: Schemas['MyReview']; t: Texts; locale: Locale }) {
  return (
    <>
      {visibleAfterReview(review.state) ? <p className="activity-row__line hint">{t.visibleAfterReview}</p> : null}
      {review.state !== 'removed' ? (
        <a className="activity-row__action" href={`/${locale}/reviews/${review.id}?edit=1`} aria-label={t.editReviewFor.replace('{name}', review.target.name)}>
          {t.editReview}
        </a>
      ) : null}
    </>
  );
}

function ActivityList({ tab }: { tab: ActivityTab }) {
  const { store, locale, texts } = useSession();
  const t = texts.activity;
  const api = store.api;
  const query = useInfiniteQuery({
    queryKey: queryKeys.activity(tab),
    queryFn: ({ pageParam }) => fetchPage(api!, tab, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor,
    enabled: api !== null,
  });

  if (query.isPending) {
    return (
      <p role="status" aria-busy="true">
        {t.loading}
      </p>
    );
  }
  if (query.isError) {
    return (
      <div className="notice notice--error" role="alert">
        <p>{t.loadError}</p>
        <button type="button" className="button button--secondary" onClick={() => void query.refetch()}>
          {t.retry}
        </button>
      </div>
    );
  }
  const items = query.data.pages.flatMap((page) => page.items);
  if (items.length === 0) {
    return (
      <div className="activity-empty">
        <span className="activity-row__icon" aria-hidden="true">
          <Icon name={TAB_ICON[tab]} />
        </span>
        <p className="empty-state">{t.empty[tab]}</p>
      </div>
    );
  }
  return (
    <>
      <ul className="activity-list">
        {items.map((item) => {
          const row = rowOf(tab, item, t, locale);
          const href = detailRoute(tab, item.id, locale);
          return (
            <li key={item.id} className="activity-row">
              <span className="activity-row__icon" aria-hidden="true">
                <Icon name={TAB_ICON[tab]} />
              </span>
              <p className="activity-row__title">{href ? <a href={href}>{row.title}</a> : row.title}</p>
              <p className="activity-row__line">{row.line}</p>
              <span className={`state-chip state-chip--${stateTone(item.state)}`}>{row.state}</span>
              {tab === 'reviews' ? <ReviewRowExtras review={item as Schemas['MyReview']} t={t} locale={locale} /> : null}
            </li>
          );
        })}
      </ul>
      {query.isFetchNextPageError && (
        <p className="notice notice--error" role="alert">
          {t.moreError}
        </p>
      )}
      {query.hasNextPage && (
        <button type="button" className="button button--secondary" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
          {query.isFetchingNextPage ? t.loading : t.loadMore}
        </button>
      )}
    </>
  );
}

/** Activity (W5): the four lists as tabs; the open tab is in the URL (?tab=) so it survives a reload or a share. */
export function ActivityView({ initialTab }: { initialTab: ActivityTab }) {
  const { state, locale, texts } = useSession();
  const [tab, setTab] = useState<ActivityTab>(initialTab);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  if (state.status !== 'signedIn') return null;
  const t = texts.activity;

  function select(next: ActivityTab, focus = false) {
    setTab(next);
    window.history.replaceState(window.history.state, '', `?tab=${next}`);
    if (focus) buttons.current[ACTIVITY_TABS.indexOf(next)]?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = ACTIVITY_TABS.indexOf(tab);
    const forward = locale === 'ar' ? 'ArrowLeft' : 'ArrowRight';
    const back = locale === 'ar' ? 'ArrowRight' : 'ArrowLeft';
    let next: number | null = null;
    if (event.key === forward) next = (index + 1) % ACTIVITY_TABS.length;
    else if (event.key === back) next = (index - 1 + ACTIVITY_TABS.length) % ACTIVITY_TABS.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = ACTIVITY_TABS.length - 1;
    if (next === null) return;
    event.preventDefault();
    select(ACTIVITY_TABS[next]!, true);
  }

  return (
    <section className="activity wide" aria-labelledby="activity-title">
      <h1 id="activity-title">{t.title}</h1>
      <p className="hint">{t.subtitle}</p>
      <div className="tabs" role="tablist" aria-labelledby="activity-title" onKeyDown={onKeyDown}>
        {ACTIVITY_TABS.map((name, index) => (
          <button
            key={name}
            ref={(element) => {
              buttons.current[index] = element;
            }}
            type="button"
            role="tab"
            id={`activity-tab-${name}`}
            aria-selected={tab === name}
            aria-controls="activity-panel"
            tabIndex={tab === name ? 0 : -1}
            className="tabs__tab"
            onClick={() => select(name)}
          >
            <Icon name={TAB_ICON[name]} />
            {t.tabs[name]}
          </button>
        ))}
      </div>
      <div id="activity-panel" role="tabpanel" aria-labelledby={`activity-tab-${tab}`} className="tabs__panel">
        <ActivityList key={tab} tab={tab} />
      </div>
    </section>
  );
}
