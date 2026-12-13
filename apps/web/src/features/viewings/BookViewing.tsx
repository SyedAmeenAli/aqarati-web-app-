'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import { call, type ApiClient } from '../../api/client';
import type { components } from '../../api/generated/openapi';
import { WeekCalendar } from '../../components/calendar/WeekCalendar';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import { formatDayLabel, formatTime, muscatDay, weekStartOf, type Day } from '../../lib/muscat-time';
import { queryKeys } from '../../state/query';
import { IntentKeys } from '../workspace/intent';
import { bookingWeek, bookProblemOf, lastBookableWeek, type BookProblem } from './booking';

type Slot = components['schemas']['AvailabilitySlot'];
type Entry = Slot & { id: string; startsAt: string };

/**
 * "Monday 7 December, 9:00 AM": a time's Muscat day and time. A slot button passes its visible range as the time, so
 * its name starts with the day and still contains the text it shows.
 */
export function slotLabel(startsAt: string, locale: Locale, template: string, time = formatTime(startsAt, locale)): string {
  return template.replace('{day}', formatDayLabel(muscatDay(startsAt), locale)).replace('{time}', time);
}

/** "9:00 AM – 9:30 AM": the visible text of a slot button. */
export function slotRange(slot: { starts_at: string; ends_at: string }, locale: Locale, template: string): string {
  return template.replace('{start}', formatTime(slot.starts_at, locale)).replace('{end}', formatTime(slot.ends_at, locale));
}

/**
 * The free times of a listing as a week (WeekCalendar: 7 columns from 600 px, a day list below), in Muscat time with
 * the zone shown, from this week to the last bookable one. Pick a time, then request it (POST, one Idempotency-Key
 * per intent, kept only while the answer is unknown). SLOT_TAKEN says so and reads the week again.
 */
export function BookViewing({
  propertyId,
  api,
  locale,
  texts,
  calendar,
  title,
}: {
  propertyId: string;
  api: ApiClient;
  locale: Locale;
  texts: Messages['booking'];
  calendar: Messages['calendar'];
  title: string;
}) {
  const client = useQueryClient();
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const keys = useRef(new IntentKeys());
  const [openedAt] = useState(() => Date.now());
  const today = muscatDay(openedAt);
  const [weekStart, setWeekStart] = useState<Day>(() => weekStartOf(today));
  const [selected, setSelected] = useState<Slot | null>(null);
  const [problem, setProblem] = useState<BookProblem | 'chooseFirst' | null>(null);
  const [booked, setBooked] = useState<{ id: string; startsAt: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const range = bookingWeek(weekStart);

  useEffect(() => {
    heading.current?.focus();
    heading.current?.scrollIntoView({ block: 'start' });
  }, []);

  const slots = useQuery({
    queryKey: queryKeys.bookingSlots(propertyId, range.from),
    queryFn: () => call(api.GET('/properties/{property_id}/availability', { params: { path: { property_id: propertyId }, query: range } })),
    // Free times change as others book: read again every time the week is shown.
    staleTime: 0,
  });
  const entries: Entry[] = (slots.data?.items ?? []).map((slot) => ({ ...slot, id: slot.slot_id, startsAt: slot.starts_at }));

  async function request() {
    if (busy) return;
    if (!selected) {
      setProblem('chooseFirst');
      return;
    }
    setBusy(true);
    setProblem(null);
    const key = keys.current.keyFor(selected.slot_id);
    try {
      const viewing = await call(
        api.POST('/properties/{property_id}/viewings', {
          params: { path: { property_id: propertyId }, header: { 'Idempotency-Key': key } },
          body: { slot_id: selected.slot_id },
        }),
      );
      keys.current.settle({ keep: false });
      setBooked({ id: viewing.id, startsAt: viewing.slot.starts_at });
      setSelected(null);
      void client.invalidateQueries({ queryKey: ['activity'] });
    } catch (error) {
      const found = bookProblemOf(error);
      keys.current.settle({ keep: found === 'unknown' });
      setProblem(found);
      if (found === 'slotTaken') setSelected(null);
    } finally {
      setBusy(false);
      void client.invalidateQueries({ queryKey: queryKeys.bookingSlotsAll(propertyId) });
    }
  }

  return (
    <section className="booking" aria-labelledby={headingId}>
      <h2 id={headingId} ref={heading} tabIndex={-1}>
        {title}
      </h2>
      <p className="hint">{texts.zone}</p>
      <div className="status-slot" role="status">
        {booked ? (
          <p className="notice">
            {slotLabel(booked.startsAt, locale, texts.requested)}{' '}
            <a href={`/${locale}/viewings/${booked.id}`}>{texts.seeViewing}</a>
          </p>
        ) : null}
      </div>
      {problem ? (
        <p className="notice notice--error" role="alert">
          {problem === 'chooseFirst' ? texts.chooseFirst : texts.problems[problem]}
        </p>
      ) : null}
      {slots.isError ? (
        <div className="notice notice--error" role="alert">
          <p>{texts.loadError}</p>
          <button type="button" className="button button--secondary" onClick={() => void slots.refetch()}>
            {texts.retry}
          </button>
        </div>
      ) : (
        <div aria-busy={slots.isPending}>
          <WeekCalendar
            variant="grid"
            headingLevel={3}
            weekStart={weekStart}
            entries={entries}
            onWeekChange={(next) => {
              setWeekStart(next);
              setSelected(null);
              setProblem(null);
            }}
            canGoBack={weekStart > weekStartOf(today)}
            canGoForward={weekStart < lastBookableWeek(today)}
            locale={locale}
            texts={{ ...calendar, noTimes: slots.isPending ? texts.loading : calendar.noTimes }}
            renderEntry={(entry) => {
              const shown = slotRange(entry, locale, calendar.timeRange);
              const chosen = selected?.slot_id === entry.slot_id;
              return (
                <button
                  type="button"
                  className={`slot-choice${chosen ? ' slot-choice--chosen' : ''}`}
                  aria-pressed={chosen}
                  aria-label={slotLabel(entry.starts_at, locale, texts.slot, shown)}
                  onClick={() => {
                    setSelected(entry);
                    setProblem(null);
                  }}
                >
                  {shown}
                </button>
              );
            }}
          />
        </div>
      )}
      {!slots.isPending && !slots.isError && entries.length === 0 ? <p className="hint">{texts.empty}</p> : null}
      <p className="actions">
        <button type="button" className="button" aria-disabled={busy} onClick={() => void request()}>
          {busy ? texts.sending : texts.request}
        </button>
      </p>
    </section>
  );
}
