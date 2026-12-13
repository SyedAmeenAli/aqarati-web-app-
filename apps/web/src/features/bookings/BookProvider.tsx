'use client';

import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';
import { call, type ApiClient } from '../../api/client';
import { formatCount } from '../../lib/format';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import { codePoints, fitCodePoints } from '../../lib/text-limit';
import { IntentKeys } from '../workspace/intent';
import { BOOKING_NOTES_MAX, WINDOWS, bookingBody, bookingDayRange, bookProblemOf, type BookProblem, type PreferredWindow } from './model';

/**
 * Book a provider (signed in, the app's T292 form): the service (the provider's own, the first chosen), a day from
 * tomorrow in Muscat, the preferred window and notes up to 500 code points; POST /maintenance/bookings with one
 * Idempotency-Key per intent (a second click while it is on its way sends nothing; an unknown outcome keeps the key
 * and the values, so Send again cannot book twice). Then the booking page.
 */
export function BookProvider({
  api,
  locale,
  providerId,
  categories,
  texts,
}: {
  api: ApiClient;
  locale: Locale;
  providerId: string;
  categories: { key: string; name: string }[];
  texts: Messages['providerBooking'];
}) {
  const id = useId();
  const router = useRouter();
  const [category, setCategory] = useState<string | null>(categories[0]?.key ?? null);
  const [date, setDate] = useState('');
  const [slotWindow, setSlotWindow] = useState<PreferredWindow | null>(null);
  const [notes, setNotes] = useState('');
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [held, setHeld] = useState(false);
  const [problem, setProblem] = useState<BookProblem | null>(null);
  const busyRef = useRef(false);
  const keys = useRef(new IntentKeys());
  const [range] = useState(() => bookingDayRange(Date.now()));

  async function send() {
    if (busyRef.current) return;
    setChecked(true);
    if (!category || !date || !slotWindow) return;
    busyRef.current = true;
    setBusy(true);
    setProblem(null);
    const key = keys.current.keyFor(`book:${providerId}`);
    try {
      const booking = await call(
        api.POST('/maintenance/bookings', {
          params: { header: { 'Idempotency-Key': key } },
          body: bookingBody({ providerId, category, date, window: slotWindow, notes }),
        }),
      );
      keys.current.settle({ keep: false });
      // Stays busy: the page is left for the booking.
      router.push(`/${locale}/bookings/${booking.id}`);
    } catch (error) {
      const found = bookProblemOf(error);
      keys.current.settle({ keep: found === 'unknown' });
      setHeld(found === 'unknown');
      setProblem(found);
      if (found === 'notInFuture') setDate('');
      if (found === 'notOffered') setCategory(null);
      busyRef.current = false;
      setBusy(false);
    }
  }

  const locked = busy || held;
  const count = formatCount(codePoints(notes), locale);
  return (
    <section className="primary-panel" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>{texts.title}</h3>
      <form
        className="form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <fieldset className="choice-group choice-group--row">
          <legend>{texts.service}</legend>
          {categories.map((item) => (
            <label key={item.key} className="field--check">
              <input type="radio" name={`${id}-service`} value={item.key} checked={category === item.key} disabled={locked} onChange={() => setCategory(item.key)} />
              <span>{item.name}</span>
            </label>
          ))}
        </fieldset>
        {checked && !category ? <p className="field-error">{texts.needService}</p> : null}
        <label className="field">
          {texts.date}
          <input
            type="date"
            value={date}
            min={range.min}
            max={range.max}
            readOnly={locked}
            aria-invalid={(checked && !date) || undefined}
            aria-describedby={`${id}-date-hint`}
            onChange={(event) => setDate(event.target.value)}
          />
        </label>
        <p id={`${id}-date-hint`} className={checked && !date ? 'field-error' : 'hint'}>
          {checked && !date ? `${texts.needDate} ` : ''}
          {texts.dateHint}
        </p>
        <fieldset className="choice-group choice-group--row">
          <legend>{texts.window}</legend>
          {WINDOWS.map((item) => (
            <label key={item} className="field--check">
              <input type="radio" name={`${id}-window`} value={item} checked={slotWindow === item} disabled={locked} onChange={() => setSlotWindow(item)} />
              <span>{texts.windows[item]}</span>
            </label>
          ))}
        </fieldset>
        {checked && !slotWindow ? <p className="field-error">{texts.needWindow}</p> : null}
        <label className="field">
          {texts.notes}
          <textarea
            dir="auto"
            value={notes}
            rows={4}
            readOnly={locked}
            placeholder={texts.notesHint}
            aria-describedby={`${id}-notes-count`}
            onChange={(event) => setNotes(fitCodePoints(event.target.value, BOOKING_NOTES_MAX))}
          />
        </label>
        <p id={`${id}-notes-count`} className="hint">
          {texts.notesCount.replace('{count}', count).replace('{max}', formatCount(BOOKING_NOTES_MAX, locale))}
        </p>
        <p className="notice">{texts.confirmNote}</p>
        {problem ? (
          <p className="notice notice--error" role="alert">
            {texts.problems[problem]}
          </p>
        ) : null}
        <p className="actions">
          <button type="submit" className="button" aria-disabled={busy || undefined}>
            {busy ? texts.sending : texts.send}
          </button>
        </p>
      </form>
    </section>
  );
}
