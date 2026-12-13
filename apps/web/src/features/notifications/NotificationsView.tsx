'use client';

import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type MouseEvent } from 'react';
import { call, newIdempotencyKey } from '../../api/client';
import type { components } from '../../api/generated/openapi';
import { formatDayTime } from '../../lib/format';
import { queryKeys } from '../../state/query';
import { Icon } from '../../components/shell/Icon';
import { useSession } from '../../state/session';
import { readerRole, webRouteFor } from './deep-links';
import { PushControl } from '../push/PushControl';

type Preference = components['schemas']['NotificationPreference'];

const PAGE_SIZE = 25;
const CATEGORIES = ['updates', 'promotions'] as const;
const CHANNELS = ['push', 'email', 'sms'] as const;

/** The inbox: newest first, the unread ones marked. Opening one marks it read, then opens its route. */
function Inbox() {
  const { state, store, locale, texts } = useSession();
  const t = texts.notifications;
  const api = store.api;
  const client = useQueryClient();
  const [opening, setOpening] = useState<string | null>(null);
  const query = useInfiniteQuery({
    queryKey: queryKeys.notifications,
    queryFn: ({ pageParam }) => call(api!.GET('/notifications', { params: { query: { limit: PAGE_SIZE, ...(pageParam ? { cursor: pageParam } : {}) } } })),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor,
    enabled: api !== null,
  });
  if (state.status !== 'signedIn') return null;
  const role = readerRole(state.me);

  /** POST read; best effort: a failed mark never keeps the user from the item. */
  const markRead = (id: string) =>
    api
      ? call(api.POST('/notifications/{notification_id}/read', { params: { path: { notification_id: id }, header: { 'Idempotency-Key': newIdempotencyKey() } } })).then(
          () => true,
          () => false,
        )
      : Promise.resolve(false);

  async function open(event: MouseEvent<HTMLAnchorElement>, id: string, unread: boolean, href: string) {
    // A right-click only opens the browser's menu: nothing happens here.
    if (event.button === 2) return;
    // A new tab or window (modifier keys, middle button): the browser opens it; this page marks it read and stays.
    if (event.button === 1 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      if (unread) {
        void markRead(id).then((done) => {
          if (done) void client.invalidateQueries({ queryKey: ['notifications'] });
        });
      }
      return;
    }
    event.preventDefault();
    if (opening) return;
    setOpening(id);
    // This page is left at once: nothing is fetched again before (the next page loads its own data).
    if (unread) await markRead(id);
    window.location.assign(href);
  }

  if (query.isPending) {
    return (
      <p role="status" aria-busy="true">
        {texts.activity.loading}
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
  if (items.length === 0) return <p className="empty-state">{t.empty}</p>;
  return (
    <>
      <ul className="inbox" aria-label={t.title}>
        {items.map((item) => {
          const unread = item.read_at === null;
          const href = webRouteFor(item.deep_link, locale, role);
          return (
            <li key={item.id} className={unread ? 'inbox__item inbox__item--unread' : 'inbox__item'}>
              <span className="inbox__icon" aria-hidden="true">
                <Icon name="bell" />
              </span>
              <a href={href} onClick={(event) => void open(event, item.id, unread, href)}
                onAuxClick={(event) => void open(event, item.id, unread, href)} aria-busy={opening === item.id}>
                <span className="inbox__title">{item.title}</span>
                <span className="inbox__body">{item.body}</span>
              </a>
              <span className="inbox__meta">
                {unread && <span className="state-chip state-chip--pending">{t.unread}</span>}
                <span>{formatDayTime(item.created_at, locale)}</span>
              </span>
            </li>
          );
        })}
      </ul>
      {query.hasNextPage && (
        <button type="button" className="button button--secondary" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
          {t.loadMore}
        </button>
      )}
    </>
  );
}

/** The six optional choices of the app: updates and promotions, by push, email and SMS. Mandatory notices are not listed. */
function Preferences() {
  const { store, texts } = useSession();
  const t = texts.notifications;
  const api = store.api;
  const client = useQueryClient();
  const [message, setMessage] = useState<'saved' | 'saveError' | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const query = useQuery({
    queryKey: queryKeys.preferences,
    queryFn: () => call(api!.GET('/me/notification-preferences')),
    enabled: api !== null,
  });

  async function change(preference: Preference, enabled: boolean) {
    if (!api) return;
    const key = `${preference.category}:${preference.channel}`;
    const before = client.getQueryData<{ items: Preference[] }>(queryKeys.preferences);
    // The box follows the click at once; a failed save puts it back.
    if (before) {
      client.setQueryData(queryKeys.preferences, {
        items: before.items.map((item) => (item.category === preference.category && item.channel === preference.channel ? { ...item, enabled } : item)),
      });
    }
    setSaving(key);
    setMessage(null);
    try {
      const saved = await call(api.PATCH('/me/notification-preferences', { body: { items: [{ category: preference.category, channel: preference.channel, enabled }] } }));
      client.setQueryData(queryKeys.preferences, saved);
      setMessage('saved');
    } catch {
      if (before) client.setQueryData(queryKeys.preferences, before);
      setMessage('saveError');
    }
    setSaving(null);
  }

  const items = query.data?.items ?? [];
  const find = (category: string, channel: string) => items.find((item) => item.category === category && item.channel === channel);
  return (
    <section id="preferences" className="preferences" aria-labelledby="preferences-title">
      <h2 id="preferences-title">{t.preferencesTitle}</h2>
      <p className="hint">{t.preferencesSubtitle}</p>
      <p className="notice">{t.mandatory}</p>
      {query.isError && (
        <p className="notice notice--error" role="alert">
          {t.preferencesError}
        </p>
      )}
      {CATEGORIES.map((category) => (
        <fieldset key={category} className="fieldset">
          <legend>{t.categories[category]}</legend>
          {CHANNELS.map((channel) => {
            const preference = find(category, channel);
            if (!preference) return null;
            const name = t.choice.replace('{category}', t.categories[category]).replace('{channel}', t.channels[channel]);
            return (
              <label key={channel} className="field field--check">
                <input
                  type="checkbox"
                  aria-label={name}
                  checked={preference.enabled}
                  disabled={saving !== null}
                  onChange={(event) => void change(preference, event.target.checked)}
                />
                <span>{t.channels[channel]}</span>
              </label>
            );
          })}
        </fieldset>
      ))}
      <p role="status" className={message === 'saveError' ? 'notice notice--error' : 'hint'}>
        {message && t[message]}
      </p>
    </section>
  );
}

/** Notifications (W5): the inbox and the notification preferences. */
export function NotificationsView() {
  const { state, texts } = useSession();
  if (state.status !== 'signedIn') return null;
  const t = texts.notifications;
  return (
    <div className="notifications">
      <h1>{t.title}</h1>
      <p className="hint">{t.subtitle}</p>
      <div className="notifications__grid">
        <div className="notifications__inbox">
          <Inbox />
        </div>
        <aside className="notifications__side">
          <Preferences />
          <PushControl />
        </aside>
      </div>
    </div>
  );
}
