'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { call, type ApiClient } from '../../api/client';
import { formatCount } from '../../lib/format';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import { codePoints, fitCodePoints } from '../../lib/text-limit';
import { queryKeys } from '../../state/query';
import { withoutContactDetails } from '../professionals/text';
import { IntentKeys } from '../workspace/intent';
import { StarsInput } from './StarsInput';
import { COMMENT_MAX, COMMENT_MIN, commentAcceptable, editBody, reviewBody, reviewProblemOf, type MyReview, type ReviewProblem, type ReviewTarget } from './model';

export type ReviewFormMode = { kind: 'write'; target: ReviewTarget; name: string } | { kind: 'edit'; review: MyReview };

/**
 * Write or edit a review (the app's T294 form): the stars, a comment of 10 to 500 code points with its counter, the
 * check note, then Send. A new review has one Idempotency-Key per intent, kept while the outcome is unknown (the
 * values are locked meanwhile and Send repeats exactly that); an edit sends the version it read. A refusal keeps what
 * was written. `onDone` gets the new review's id (write) or the edited review (edit).
 */
export function ReviewForm({
  api,
  locale,
  texts,
  mode,
  onDone,
  onCancel,
  onChanged,
}: {
  api: ApiClient;
  locale: Locale;
  texts: Messages['review'];
  mode: ReviewFormMode;
  onDone: (result: { id: string; review?: MyReview }) => void;
  onCancel?: () => void;
  /** An edit refused because the review changed: the page reads it again. */
  onChanged?: () => void;
}) {
  const id = useId();
  const client = useQueryClient();
  const editing = mode.kind === 'edit' ? mode.review : null;
  const [stars, setStars] = useState<number | null>(editing?.stars ?? null);
  const [comment, setComment] = useState(editing?.comment ?? '');
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [held, setHeld] = useState(false);
  const [problem, setProblem] = useState<ReviewProblem | null>(null);
  const busyRef = useRef(false);
  const keys = useRef(new IntentKeys());
  const title = editing ? texts.editTitle : texts.writeTitle;
  const name = withoutContactDetails(editing ? editing.target.name : mode.kind === 'write' ? mode.name : '');
  const starsMissing = checked && stars === null;
  const commentWrong = checked && !commentAcceptable(comment);

  async function send() {
    if (busyRef.current) return;
    setChecked(true);
    if (stars === null || !commentAcceptable(comment)) return;
    busyRef.current = true;
    setBusy(true);
    setProblem(null);
    try {
      if (mode.kind === 'write') {
        const key = keys.current.keyFor(`review:${mode.target.kind}:${mode.target.referenceId}`);
        const created = await call(api.POST('/reviews', { params: { header: { 'Idempotency-Key': key } }, body: reviewBody(mode.target, stars, comment) }));
        keys.current.settle({ keep: false });
        setHeld(false);
        onDone({ id: created.id });
      } else {
        const body = editBody(mode.review, stars, comment);
        if (!body) {
          onDone({ id: mode.review.id, review: mode.review });
          return;
        }
        const edited = await call(api.PATCH('/reviews/{review_id}', { params: { path: { review_id: mode.review.id } }, body }));
        onDone({ id: edited.id, review: edited });
      }
      void client.invalidateQueries({ queryKey: queryKeys.myReviews });
      void client.invalidateQueries({ queryKey: ['activity'] });
    } catch (error) {
      const found = reviewProblemOf(error);
      keys.current.settle({ keep: found === 'unknown' });
      setHeld(mode.kind === 'write' && found === 'unknown');
      setProblem(found);
      if (found === 'changed') onChanged?.();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  // The text as sent: the counter and the check agree with the API.
  const count = codePoints(comment.trim());
  const locked = busy || held;
  return (
    <section className="review-form" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{title}</h2>
      <p className="hint">{texts.about.replace('{name}', name)}</p>
      <form
        className="form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <StarsField texts={texts} locale={locale} value={stars} onChange={setStars} disabled={locked} missing={starsMissing} id={id} />
        <label className="field">
          {texts.comment}
          <textarea
            dir="auto"
            value={comment}
            rows={5}
            readOnly={locked}
            placeholder={texts.commentHint}
            aria-invalid={commentWrong || undefined}
            aria-describedby={`${id}-count`}
            onChange={(event) => setComment(fitCodePoints(event.target.value, COMMENT_MAX))}
          />
        </label>
        <p id={`${id}-count`} className={commentWrong ? 'field-error' : 'hint'}>
          {commentWrong && count < COMMENT_MIN ? `${texts.commentShort.replace('{min}', formatCount(COMMENT_MIN, locale))} · ` : ''}
          {texts.commentCount.replace('{count}', formatCount(count, locale)).replace('{max}', formatCount(COMMENT_MAX, locale))}
        </p>
        <p className="hint">{texts.checkNote}</p>
        {problem ? (
          <p className="notice notice--error" role="alert">
            {texts.problems[problem]}
          </p>
        ) : null}
        <p className="actions">
          <button type="submit" className="button" aria-disabled={busy || undefined}>
            {busy ? texts.sending : held ? texts.sendAgain : editing ? texts.save : texts.send}
          </button>
          {onCancel ? (
            <button type="button" className="button button--secondary" onClick={onCancel}>
              {texts.cancelEdit}
            </button>
          ) : null}
        </p>
      </form>
    </section>
  );
}

function StarsField({ texts, locale, value, onChange, disabled, missing, id }: { texts: Messages['review']; locale: Locale; value: number | null; onChange: (value: number) => void; disabled: boolean; missing: boolean; id: string }) {
  return (
    <div className="field">
      <StarsInput value={value} onChange={onChange} locale={locale} label={texts.starsLabel} starsOf={texts.starsOf} disabled={disabled} invalid={missing} describedBy={missing ? `${id}-stars-error` : undefined} />
      {missing ? (
        <p id={`${id}-stars-error`} className="field-error">
          {texts.ratingNone}
        </p>
      ) : null}
    </div>
  );
}

