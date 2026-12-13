'use client';

import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';
import { call, type ApiClient } from '../../api/client';
import { formatCount } from '../../lib/format';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import { codePoints, fitCodePoints } from '../../lib/text-limit';
import { IntentKeys } from '../workspace/intent';
import { ENGAGEMENT_NOTE_MAX, engagementBody, requestProblemOf, type RequestProblem } from './model';

/**
 * Request an engagement (signed in, the app's T291 sheet): an optional note up to 300 code points, then
 * POST /professionals/{id}/engagements with one Idempotency-Key per intent (an unknown outcome keeps the key and the
 * note, so Send again cannot request twice). Then the engagement page.
 */
export function RequestEngagement({
  api,
  locale,
  professionalId,
  name,
  texts,
}: {
  api: ApiClient;
  locale: Locale;
  professionalId: string;
  name: string;
  texts: Messages['engagementRequest'];
}) {
  const id = useId();
  const router = useRouter();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [held, setHeld] = useState(false);
  const [problem, setProblem] = useState<RequestProblem | null>(null);
  const busyRef = useRef(false);
  const keys = useRef(new IntentKeys());

  async function send() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setProblem(null);
    const key = keys.current.keyFor(`engage:${professionalId}`);
    try {
      const engagement = await call(
        api.POST('/professionals/{professional_id}/engagements', {
          params: { path: { professional_id: professionalId }, header: { 'Idempotency-Key': key } },
          body: engagementBody(note),
        }),
      );
      keys.current.settle({ keep: false });
      // Stays busy: the page is left for the engagement.
      router.push(`/${locale}/engagements/${engagement.id}`);
    } catch (error) {
      const found = requestProblemOf(error);
      keys.current.settle({ keep: found === 'unknown' });
      setHeld(found === 'unknown');
      setProblem(found);
      busyRef.current = false;
      setBusy(false);
    }
  }

  const count = formatCount(codePoints(note), locale);
  return (
    <section className="primary-panel" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>{texts.title}</h3>
      <p>{texts.body.replace('{name}', name)}</p>
      <form
        className="form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <label className="field">
          {texts.note}
          <textarea
            dir="auto"
            value={note}
            rows={3}
            readOnly={busy || held}
            placeholder={texts.noteHint}
            aria-describedby={`${id}-note-count`}
            onChange={(event) => setNote(fitCodePoints(event.target.value, ENGAGEMENT_NOTE_MAX))}
          />
        </label>
        <p id={`${id}-note-count`} className="hint">
          {texts.noteCount.replace('{count}', count).replace('{max}', formatCount(ENGAGEMENT_NOTE_MAX, locale))}
        </p>
        {problem ? (
          <p className="notice notice--error" role="alert">
            {texts.problems[problem].replace('{name}', name)}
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
