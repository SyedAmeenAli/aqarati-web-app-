'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { call, type ApiClient } from '../../api/client';
import type { SessionState } from '../../state/guards';
import type { Locale } from '../../lib/locale';
import type { PublicConfig } from '../../lib/public-config';
import { pageQueryClient } from '../../state/query';
import { storeFor } from '../../state/session';
import { BookViewing } from '../viewings/BookViewing';
import { IntentKeys } from '../workspace/intent';
import { contactProblemOf, revealContact, telHref, whatsappHref, type Channel, type Contact, type ContactPorts, type ContactProblem, type ContactTarget } from './contact';
import { BOOKING_SLOT_ID } from './booking-slot';
import type { ContactTexts } from './ContactActions';
import { PRIMARY_PANEL_ID, type PrimaryAction } from './primary';

// The page's own forms load only when opened.
const BookProvider = lazy(() => import('../bookings/BookProvider').then((module) => ({ default: module.BookProvider })));
const RequestEngagement = lazy(() => import('../engagements/RequestEngagement').then((module) => ({ default: module.RequestEngagement })));

const LOADING: SessionState = { status: 'loading' };

function portsFor(api: ApiClient): ContactPorts {
  return {
    postLead: async (body, key) => {
      await call(api.POST('/leads', { params: { header: { 'Idempotency-Key': key } }, body }));
    },
    readContact: async ({ kind, id }) => {
      switch (kind) {
        case 'property':
          return (await call(api.GET('/properties/{property_id}', { params: { path: { property_id: id } } }))).contact ?? null;
        case 'professional':
          return (await call(api.GET('/professionals/{professional_id}', { params: { path: { professional_id: id } } }))).contact ?? null;
        case 'provider':
          return (await call(api.GET('/maintenance/providers/{provider_id}', { params: { path: { provider_id: id } } }))).contact ?? null;
        case 'broker':
          return (await call(api.GET('/aqarati-brokers/{broker_id}', { params: { path: { broker_id: id } } }))).contact ?? null;
      }
    },
  };
}

/** The signed-in actions, from the page's session store; anyone else sees the sign-in links (fallback). */
export function SignedInActions(props: {
  locale: Locale;
  config: PublicConfig;
  target: ContactTarget;
  texts: ContactTexts;
  before?: ReactNode;
  primary?: PrimaryAction;
  fallback: ReactNode;
}) {
  const store = storeFor(props.config, props.locale);
  useEffect(() => store.start(), [store]);
  const state = useSyncExternalStore(store.subscribe, store.getState, () => LOADING);
  if (state.status !== 'signedIn' || !store.api) return props.fallback;
  // A new user starts from nothing: what another user was shown is dropped with the old component.
  return (
    <QueryClientProvider client={pageQueryClient()}>
      <Actions key={state.me.user.id} api={store.api} {...props} />
    </QueryClientProvider>
  );
}

type Revealed = { channel: Channel; contact: Contact; touch: boolean };

function Actions({
  api,
  locale,
  target,
  texts,
  before,
  primary,
}: {
  api: ApiClient;
  locale: Locale;
  target: ContactTarget;
  texts: ContactTexts;
  before?: ReactNode;
  primary?: PrimaryAction;
}) {
  const t = texts.contact;
  const keys = useRef(new IntentKeys());
  // A second click while a tap is on its way is the same tap: nothing more is sent.
  const busyRef = useRef(false);
  const [busy, setBusy] = useState<Channel | null>(null);
  const [revealed, setRevealed] = useState<Revealed | null>(null);
  const [problem, setProblem] = useState<{ problem: ContactProblem; requestId: string | undefined } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [blockedLink, setBlockedLink] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);
  const [primaryOpen, setPrimaryOpen] = useState(false);
  const ports = useRef(portsFor(api));

  async function tap(channel: Channel) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(channel);
    setProblem(null);
    setNotice(null);
    setBlockedLink(null);
    setRevealed(null);
    const key = keys.current.keyFor(`${target.kind}:${target.id}:${channel}`);
    try {
      const contact = await revealContact(target, channel, key, ports.current);
      keys.current.settle({ keep: false });
      if (channel === 'whatsapp') {
        const href = whatsappHref(contact.phone_e164);
        if (!href) throw new Error('not a phone number');
        const opened = window.open(href, '_blank');
        if (opened) {
          opened.opener = null;
          setNotice(t.whatsappOpened);
        } else {
          setBlockedLink(href);
        }
      } else {
        setRevealed({ channel, contact, touch: window.matchMedia('(pointer: coarse)').matches });
      }
    } catch (error) {
      const found = contactProblemOf(error);
      keys.current.settle({ keep: found.problem === 'unknown' });
      setProblem(found);
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  }

  async function copy(phone: string) {
    try {
      await navigator.clipboard.writeText(phone);
      setNotice(t.copied);
    } catch {
      setNotice(t.copyFailed);
    }
  }

  const tel = revealed ? telHref(revealed.contact.phone_e164) : null;
  const bookingPanel =
    booking && texts.booking && texts.calendar ? (
      <BookViewing propertyId={target.id} api={api} locale={locale} texts={texts.booking} calendar={texts.calendar} title={texts.booking.title} />
    ) : null;

  return (
    <>
      <ul className="listing-actions__list">
        {primary ? (
          <li>
            <button type="button" className="button" aria-expanded={primaryOpen} aria-controls={PRIMARY_PANEL_ID} onClick={() => setPrimaryOpen(!primaryOpen)}>
              {primary.label}
            </button>
          </li>
        ) : (
          before
        )}
        {(['call', 'whatsapp'] as const).map((channel) => (
          <li key={channel}>
            <button type="button" className="button button--secondary" aria-disabled={busy !== null} onClick={() => void tap(channel)}>
              {busy === channel ? t.working : texts[channel]}
            </button>
          </li>
        ))}
        {texts.book ? (
          <li>
            <button type="button" className="button" aria-expanded={booking} aria-controls={BOOKING_SLOT_ID} onClick={() => setBooking(!booking)}>
              {texts.book}
            </button>
          </li>
        ) : null}
      </ul>
      {/* Always on the page, so the text put into it is announced. */}
      <div className="status-slot" role="status">
        {notice ? <p className="notice">{notice}</p> : null}
      </div>
      {problem ? (
        <div className="notice notice--error" role="alert">
          <p>{t.problems[problem.problem]}</p>
          {problem.requestId ? (
            <p className="hint">
              {t.requestId}: <span dir="ltr">{problem.requestId}</span>
            </p>
          ) : null}
        </div>
      ) : null}
      {blockedLink ? (
        <p>
          <a className="button" href={blockedLink} target="_blank" rel="noopener noreferrer">
            {t.openWhatsapp}
          </a>
        </p>
      ) : null}
      {revealed ? (
        <div className="contact-reveal" role="group" aria-label={t.numberOf.replace('{name}', revealed.contact.display_name)}>
          <p className="contact-reveal__name">{revealed.contact.display_name}</p>
          <p className="contact-reveal__number">
            <bdi dir="ltr">{revealed.contact.phone_e164}</bdi>
          </p>
          <p className="actions">
            {revealed.touch && tel ? (
              <a className="button" href={tel}>
                {t.callNow}
              </a>
            ) : null}
            <button type="button" className="button button--secondary" onClick={() => void copy(revealed.contact.phone_e164)}>
              {t.copy}
            </button>
          </p>
        </div>
      ) : null}
      {primary ? (
        <div id={PRIMARY_PANEL_ID} hidden={!primaryOpen}>
          {primaryOpen ? (
            <Suspense fallback={null}>
              {primary.kind === 'book' ? (
                <BookProvider api={api} locale={locale} providerId={primary.providerId} categories={primary.categories} texts={primary.texts} />
              ) : (
                <RequestEngagement api={api} locale={locale} professionalId={primary.professionalId} name={primary.name} texts={primary.texts} />
              )}
            </Suspense>
          ) : null}
        </div>
      ) : null}
      {bookingPanel ? withSlot(bookingPanel) : null}
    </>
  );
}

// The booking panel opens only after a click, so the full-width slot on the listing page is looked up in the browser.
function withSlot(panel: ReactNode) {
  const slot = document.getElementById(BOOKING_SLOT_ID);
  return slot ? createPortal(panel, slot) : panel;
}
