'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { call, newIdempotencyKey } from '../../api/client';
import type { components } from '../../api/generated/openapi';
import { Icon } from '../../components/shell/Icon';
import { formatDayTime, formatListTime } from '../../lib/format';
import { queryKeys } from '../../state/query';
import { useSession } from '../../state/session';
import { plainText } from '../professionals/contact-filter';

type Conversation = components['schemas']['Conversation'];

/** The list is asked for again this often while the tab is visible; an open conversation more often. */
const LIST_POLL_MS = 10_000;
const THREAD_POLL_MS = 5_000;
const MAX_LENGTH = 2000;

function Avatar({ party }: { party: Conversation['other_party'] }) {
  const name = plainText(party.organization_name ?? party.display_name);
  // The approved photo, or the first letter: never a stand-in photo of a person.
  return party.photo_url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="chat__avatar" src={party.photo_url} alt="" width={40} height={40} />
  ) : (
    <span className="chat__avatar chat__avatar--letter" aria-hidden="true">
      {[...name][0] ?? '·'}
    </span>
  );
}

function Thread({ conversation }: { conversation: Conversation }) {
  const { store, locale, texts } = useSession();
  const t = texts.chat;
  const api = store.api!;
  const client = useQueryClient();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const key = useRef(newIdempotencyKey());
  const id = conversation.id;

  const messages = useInfiniteQuery({
    queryKey: queryKeys.chatMessages(id),
    queryFn: ({ pageParam }) => call(api.GET('/conversations/{conversation_id}/messages', { params: { path: { conversation_id: id }, query: { limit: 30, ...(pageParam ? { before: pageParam } : {}) } } })),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.has_more ? (last.items[last.items.length - 1]?.id ?? null) : null),
    refetchInterval: THREAD_POLL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
  });
  // Pages are newest first; the screen reads oldest first. Polling refreshes page one only, which is what new messages land in.
  const items = (messages.data?.pages ?? []).flatMap((page) => page.items).slice().reverse();
  const newest = messages.data?.pages[0]?.items[0];
  const newestId = newest?.id;
  const newestSender = newest?.sender;

  // New message arrives or the thread opens: scroll to it and tell the API it was read (the list's unread count follows).
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [newestId]);
  useEffect(() => {
    if (!newestId || conversation.unread_count === 0 || newestSender === 'me') return;
    void call(api.POST('/conversations/{conversation_id}/read', { params: { path: { conversation_id: id }, header: { 'Idempotency-Key': newIdempotencyKey() } }, body: { up_to_message_id: newestId } })).then(
      () => client.invalidateQueries({ queryKey: queryKeys.chatList }),
      () => undefined,
    );
  }, [newestId, newestSender, conversation.unread_count, api, id, client]);

  const send = useMutation({
    mutationFn: (body: string) => call(api.POST('/conversations/{conversation_id}/messages', { params: { path: { conversation_id: id }, header: { 'Idempotency-Key': key.current } }, body: { body } })),
    onSuccess: () => {
      key.current = newIdempotencyKey();
      setDraft('');
      setError(false);
      void client.invalidateQueries({ queryKey: queryKeys.chatMessages(id) });
      void client.invalidateQueries({ queryKey: queryKeys.chatList });
    },
    // The key is kept: pressing Send again retries the same intent.
    onError: () => setError(true),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (body && !send.isPending) send.mutate(body);
  }

  return (
    <section className="chat__thread" aria-label={t.thread}>
      <header className="chat__thread-head">
        <Avatar party={conversation.other_party} />
        <div>
          <h2>{plainText(conversation.other_party.organization_name ?? conversation.other_party.display_name)}</h2>
          <p className="hint">{plainText(conversation.context.title)}</p>
        </div>
      </header>
      <div className="chat__messages" role="log" aria-live="polite">
        {messages.hasNextPage && (
          <button type="button" className="button button--secondary button--small" disabled={messages.isFetchingNextPage} onClick={() => void messages.fetchNextPage()}>
            {t.older}
          </button>
        )}
        {messages.isPending && <p role="status">{t.loading}</p>}
        {messages.isError && (
          <p className="notice notice--error" role="alert">
            {t.loadError}
          </p>
        )}
        {items.map((message, index) => {
          const separator = index === 0 || message.created_at.slice(0, 10) !== items[index - 1]!.created_at.slice(0, 10);
          return (
            <div key={message.id} className="chat__row">
              {separator && <p className="chat__day">{new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'Asia/Muscat' }).format(new Date(message.created_at))}</p>}
              <p className={`chat__bubble chat__bubble--${message.sender}`}>
                {message.removed ? <em>{t.removed}</em> : plainText(message.body ?? '')}
                <span className="chat__time">{formatDayTime(message.created_at, locale)}</span>
              </p>
            </div>
          );
        })}
        {send.isPending && send.variables ? (
          <div className="chat__row">
            <p className="chat__bubble chat__bubble--me chat__bubble--pending">
              {send.variables}
              <span className="chat__time">{t.sending}</span>
            </p>
          </div>
        ) : null}
        {!messages.isPending && !send.isPending && items.length === 0 && <p className="empty-state">{t.noMessages}</p>}
        <div ref={end} />
      </div>
      {conversation.blocked ? (
        <p className="notice" role="status">
          {conversation.blocked_by_me ? t.blockedByMe : t.blocked}
        </p>
      ) : (
        <form className="chat__composer" onSubmit={submit}>
          <label className="visually-hidden" htmlFor="chat-draft">
            {t.write}
          </label>
          <textarea
            id="chat-draft"
            value={draft}
            maxLength={MAX_LENGTH}
            rows={2}
            placeholder={t.write}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) submit(event);
            }}
          />
          <button type="submit" className="button" disabled={!draft.trim() || send.isPending}>
            <Icon name="send" />
            <span>{t.send}</span>
          </button>
          {error && (
            <p className="notice notice--error" role="alert">
              {t.sendError}
            </p>
          )}
        </form>
      )}
    </section>
  );
}

/** Messages: the same conversations as the phone app (one API), refreshed by polling while the tab is visible. */
export function ChatView() {
  const { state, store, locale, texts } = useSession();
  const t = texts.chat;
  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const list = useQuery({
    queryKey: queryKeys.chatList,
    queryFn: () => call(store.api!.GET('/conversations', { params: { query: { limit: 50 } } })),
    enabled: store.api !== null,
    refetchInterval: LIST_POLL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
  });
  if (state.status !== 'signedIn') return null;
  const all = list.data?.items ?? [];
  const needle = search.trim().toLowerCase();
  const shown = needle ? all.filter((c) => `${c.other_party.display_name} ${c.other_party.organization_name ?? ''} ${c.context.title}`.toLowerCase().includes(needle)) : all;
  const current = all.find((c) => c.id === selected) ?? null;

  return (
    <div className="chat">
      <h1 className="visually-hidden">{t.title}</h1>
      <aside className={current ? 'chat__list chat__list--hidden-phone' : 'chat__list'} aria-label={t.title}>
        <div className="chat__list-head">
          <h2>{t.title}</h2>
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.search} aria-label={t.search} />
        </div>
        {list.isPending && <p role="status">{t.loading}</p>}
        {list.isError && (
          <p className="notice notice--error" role="alert">
            {t.loadError}
          </p>
        )}
        {!list.isPending && !list.isError && shown.length === 0 && <p className="empty-state">{t.empty}</p>}
        <ul>
          {shown.map((c) => (
            <li key={c.id}>
              <button type="button" className={`chat__item${c.id === selected ? ' chat__item--active' : ''}${c.unread_count > 0 ? ' chat__item--unread' : ''}`} aria-current={c.id === selected} onClick={() => setSelected(c.id)}>
                <Avatar party={c.other_party} />
                <span className="chat__item-text">
                  <span className="chat__item-name">{plainText(c.other_party.organization_name ?? c.other_party.display_name)}</span>
                  <span className="chat__item-context">{plainText(c.context.title)}</span>
                  <span className="chat__item-last">{c.last_message ? (c.last_message.body === null ? t.removed : `${c.last_message.sender === 'me' ? t.you : ''}${plainText(c.last_message.body)}`) : t.noMessages}</span>
                </span>
                <span className="chat__item-meta">
                  {c.last_message && <time dateTime={c.last_message.created_at}>{formatListTime(c.last_message.created_at, locale)}</time>}
                  {c.unread_count > 0 && <span className="chat__unread" aria-label={t.unread.replace('{count}', String(c.unread_count))}>{c.unread_count}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      {current ? (
        <>
          <button type="button" className="button button--secondary button--small chat__back" onClick={() => setSelected(null)}>
            <Icon name="chevron-left" />
            {t.back}
          </button>
          <Thread key={current.id} conversation={current} />
          <aside className="chat__context" aria-label={t.about}>
            <h2>{t.about}</h2>
            {current.context.thumbnail_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={current.context.thumbnail_url} alt="" width={280} height={190} />
            )}
            <p className="chat__context-title">{plainText(current.context.title)}</p>
            <p className="hint">{t.contextTypes[current.context.type]}</p>
          </aside>
        </>
      ) : (
        <p className="chat__pick empty-state">{t.pick}</p>
      )}
    </div>
  );
}
