'use client';

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { call, type ApiClient } from '../../api/client';
import { formatCount } from '../../lib/format';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import type { PublicConfig } from '../../lib/public-config';
import { codePoints, fitCodePoints } from '../../lib/text-limit';
import type { SessionState } from '../../state/guards';
import { storeFor } from '../../state/session';
import { IntentKeys } from '../workspace/intent';
import { REPORT_NOTE_MAX, REPORT_REASONS, reportProblemOf, type ReportProblem, type ReportReason } from './model';
import { readMyReviews } from './my-reviews';
import type { ReportSessionValue } from './report-context';

const LOADING: SessionState = { status: 'loading' };

/** The signed-in part of Report: the visitor's own reviews, what this page reported, and the dialog. */
export function ReportSession({ locale, config, texts, onChange }: { locale: Locale; config: PublicConfig; texts: Messages['reviewReport']; onChange: (value: ReportSessionValue | null) => void }) {
  const store = storeFor(config, locale);
  useEffect(() => store.start(), [store]);
  const state = useSyncExternalStore(store.subscribe, store.getState, () => LOADING);
  const signedIn = state.status === 'signedIn' && store.api !== null;
  useEffect(() => {
    if (!signedIn) onChange(null);
  }, [signedIn, onChange]);
  if (state.status !== 'signedIn' || !store.api) return null;
  // A new user starts from nothing: what another user was shown is dropped with the old component.
  return <UserReports key={state.me.user.id} api={store.api} locale={locale} texts={texts} onChange={onChange} />;
}

function UserReports({ api, locale, texts, onChange }: { api: ApiClient; locale: Locale; texts: Messages['reviewReport']; onChange: (value: ReportSessionValue | null) => void }) {
  const [mine, setMine] = useState<ReadonlySet<string> | null>(null);
  const [reported, setReported] = useState<ReadonlySet<string>>(() => new Set());
  const [target, setTarget] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    let live = true;
    readMyReviews(api)
      .then((items) => {
        if (live) setMine(new Set(items.map((item) => item.id)));
      })
      // Not known: nothing is offered rather than Report on the visitor's own review.
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [api]);

  const value = useMemo<ReportSessionValue | null>(() => (mine ? { mine, reported, texts, open: setTarget } : null), [mine, reported, texts]);
  useEffect(() => onChange(value), [value, onChange]);
  useEffect(() => () => onChange(null), [onChange]);

  if (!target) return null;
  return (
    <ReportDialog
      key={target.id}
      api={api}
      locale={locale}
      review={target}
      texts={texts}
      onReported={(id) => setReported((old) => new Set(old).add(id))}
      onClose={() => setTarget(null)}
    />
  );
}

function ReportDialog({
  api,
  locale,
  review,
  texts,
  onReported,
  onClose,
}: {
  api: ApiClient;
  locale: Locale;
  review: { id: string; name: string };
  texts: Messages['reviewReport'];
  onReported: (id: string) => void;
  onClose: () => void;
}) {
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const keys = useRef(new IntentKeys());
  const busyRef = useRef(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [held, setHeld] = useState(false);
  const [done, setDone] = useState<'sent' | 'already' | null>(null);
  const [problem, setProblem] = useState<Exclude<ReportProblem, 'already'> | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  async function send() {
    if (busyRef.current) return;
    setChecked(true);
    if (!reason) return;
    busyRef.current = true;
    setBusy(true);
    setProblem(null);
    const key = keys.current.keyFor(`report:${review.id}`);
    const trimmed = note.trim();
    try {
      await call(
        api.POST('/reviews/{review_id}/reports', {
          params: { path: { review_id: review.id }, header: { 'Idempotency-Key': key } },
          body: trimmed ? { reason, note: trimmed } : { reason },
        }),
      );
      keys.current.settle({ keep: false });
      setDone('sent');
      onReported(review.id);
    } catch (error) {
      const found = reportProblemOf(error);
      keys.current.settle({ keep: found === 'unknown' });
      if (found === 'already') {
        setDone('already');
        onReported(review.id);
      } else {
        setHeld(found === 'unknown');
        setProblem(found);
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const locked = busy || held;
  return (
    <dialog ref={ref} className="confirm-dialog report-dialog" aria-labelledby={`${id}-title`} onClose={onClose}>
      <h2 id={`${id}-title`}>{texts.title}</h2>
      {done ? (
        <div role="status">
          {done === 'sent' ? (
            <>
              <p>
                <strong>{texts.doneTitle}</strong>
              </p>
              <p>{texts.doneBody}</p>
            </>
          ) : (
            <p>{texts.already}</p>
          )}
        </div>
      ) : (
        <form
          className="form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <p>{texts.body}</p>
          <fieldset className="choice-group" aria-describedby={checked && !reason ? `${id}-need` : undefined}>
            <legend>{texts.reason}</legend>
            {REPORT_REASONS.map((item) => (
              <label key={item} className="field--check">
                <input type="radio" name={`${id}-reason`} value={item} checked={reason === item} disabled={locked} onChange={() => setReason(item)} />
                <span>{texts.reasons[item]}</span>
              </label>
            ))}
          </fieldset>
          {checked && !reason ? (
            <p id={`${id}-need`} className="field-error">
              {texts.needReason}
            </p>
          ) : null}
          <label className="field">
            {texts.note}
            <textarea dir="auto" value={note} rows={3} readOnly={locked} aria-describedby={`${id}-count`} onChange={(event) => setNote(fitCodePoints(event.target.value, REPORT_NOTE_MAX))} />
          </label>
          <p id={`${id}-count`} className="hint">
            {texts.noteCount.replace('{count}', formatCount(codePoints(note), locale)).replace('{max}', formatCount(REPORT_NOTE_MAX, locale))}
          </p>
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
      )}
      <p className="actions">
        <button type="button" className="button button--secondary" onClick={() => ref.current?.close()}>
          {texts.close}
        </button>
      </p>
    </dialog>
  );
}
