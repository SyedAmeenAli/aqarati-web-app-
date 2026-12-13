'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent } from 'react';
import { call } from '../../../api/client';
import { ApiError } from '../../../api/errors';
import type { components } from '../../../api/generated/openapi';
import { formatCount, formatDay, formatPrice } from '../../../lib/format';
import type { Messages } from '../../../lib/messages';
import { queryKeys } from '../../../state/query';
import { useSession } from '../../../state/session';
import { IntentKeys } from '../intent';
import {
  actionsFor,
  changeState,
  keepsKey,
  needsSalePrice,
  problemOf,
  readsAgain,
  refusedDocuments,
  salePrice,
  stageOf,
  stageTone,
  statusTargetsFor,
  type Problem,
  type StatusTarget,
} from './model';

type Detail = components['schemas']['PropertyDetail'];
type Texts = Messages['workspace']['manage'];

type Done = { kind: 'marked'; target: StatusTarget } | { kind: 'renewed'; expiresAt: string | null } | { kind: 'resubmitted' };

function doneText(done: Done, t: Texts, format: (iso: string) => string): string {
  switch (done.kind) {
    case 'marked':
      return t.marked[done.target];
    case 'renewed':
      return done.expiresAt ? t.renewed.replace('{date}', format(done.expiresAt)) : t.renewedNoDate;
    case 'resubmitted':
      return t.backInReview;
  }
}

/**
 * One of the caller's listings (W6): GET /properties/{id} with the token answers in owner scope (owner_view: both
 * states, the reviewer's reason, the expiry). The actions of its state, as the app: each is one API call on this one
 * listing with one Idempotency-Key per intent. A refusal that means the listing changed (VERSION_MISMATCH,
 * ILLEGAL_TRANSITION) reads it again and says why.
 */
export function ListingManageView({ id }: { id: string }) {
  const { state, store, locale, texts } = useSession();
  const api = store.api;
  const client = useQueryClient();
  const t = texts.workspace.manage;
  const keys = useRef(new IntentKeys());
  const markDialog = useRef<HTMLDialogElement>(null);
  const renewDialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [target, setTarget] = useState<StatusTarget | null>(null);
  const [price, setPrice] = useState('');

  const listing = useQuery({
    queryKey: queryKeys.ownListing(id),
    queryFn: () => call(api!.GET('/properties/{property_id}', { params: { path: { property_id: id } } })),
    enabled: state.status === 'signedIn' && api !== null,
  });

  if (state.status !== 'signedIn') return null;
  const back = (
    <p>
      <a href={`/${locale}/workspace/listings`}>{t.back}</a>
    </p>
  );

  if (listing.isPending) {
    return (
      <p role="status" aria-busy="true">
        {t.loading}
      </p>
    );
  }
  const gone = (listing.isError && listing.error instanceof ApiError && listing.error.status === 404) || (listing.data && !listing.data.owner_view);
  if (gone) {
    return (
      <section aria-labelledby="manage-title">
        {back}
        <h1 id="manage-title">{t.notAvailable}</h1>
        <p>{t.notAvailableBody}</p>
      </section>
    );
  }
  if (!listing.data) {
    return (
      <section aria-labelledby="manage-title">
        {back}
        <h1 id="manage-title">{t.title}</h1>
        <div className="notice notice--error" role="alert">
          <p>{t.loadError}</p>
          <button type="button" className="button button--secondary" onClick={() => void listing.refetch()}>
            {t.retry}
          </button>
        </div>
      </section>
    );
  }

  const detail: Detail = listing.data;
  const view = detail.owner_view!;
  const stage = stageOf(view);
  const change = changeState(view);
  const version = view.version ?? 0;
  const actions = actionsFor(view);
  const refused = refusedDocuments(view);
  const reasons = texts.documents.reasons;
  const reasonLabel = (code: string | null | undefined) => (code && Object.hasOwn(reasons, code) ? reasons[code as keyof typeof reasons] : null);
  const reason = stage === 'refused' || stage === 'needsChanges' ? reasonLabel(view.rejection_reason) : null;
  const place = detail.location;
  const name = (part: { name_en: string; name_ar: string } | null) => (part ? (locale === 'ar' ? part.name_ar : part.name_en) : null);
  const location = [name(place.area), name(place.wilayat), name(place.governorate)].filter(Boolean).join(locale === 'ar' ? '، ' : ', ');
  const type = [
    texts.listing.types[detail.property_type as keyof Messages['listing']['types']],
    texts.listing.purposes[detail.listing_type as keyof Messages['listing']['purposes']],
  ]
    .filter(Boolean)
    .join(' · ');

  /** One action: one call with the intent's key; the answer replaces the listing, a refusal may read it again. */
  async function run(intent: string, send: (key: string) => Promise<Detail>, success: (answer: Detail) => Done) {
    if (busy) return false;
    setBusy(true);
    setProblem(null);
    setDone(null);
    const key = keys.current.keyFor(intent);
    try {
      const answer = await send(key);
      keys.current.settle({ keep: false });
      client.setQueryData(queryKeys.ownListing(id), answer);
      void client.invalidateQueries({ queryKey: queryKeys.myListingsAll });
      setDone(success(answer));
      return true;
    } catch (error) {
      const found = problemOf(error);
      keys.current.settle({ keep: keepsKey(found) });
      setProblem(found);
      if (readsAgain(found)) {
        void client.invalidateQueries({ queryKey: queryKeys.ownListing(id) });
        void client.invalidateQueries({ queryKey: queryKeys.myListingsAll });
      }
      return false;
    } finally {
      setBusy(false);
    }
  }

  function openMarkAs() {
    setTarget(null);
    setPrice('');
    markDialog.current?.showModal();
  }

  async function confirmMarkAs(event: FormEvent) {
    event.preventDefault();
    if (!target) return;
    const withPrice = needsSalePrice(detail.listed_via, target);
    const sold = withPrice ? salePrice(price) : null;
    if (withPrice && !sold) return;
    markDialog.current?.close();
    const chosen = target;
    await run(
      `status:${chosen}:${sold ?? ''}:${version}`,
      (key) =>
        call(
          api!.POST('/properties/{property_id}/status', {
            params: { path: { property_id: id }, header: { 'Idempotency-Key': key } },
            body: sold ? { status: chosen, sold_price: sold, version } : { status: chosen, version },
          }),
        ),
      () => ({ kind: 'marked', target: chosen }),
    );
  }

  async function confirmRenew() {
    renewDialog.current?.close();
    await run(
      'renew',
      (key) => call(api!.POST('/properties/{property_id}/renew', { params: { path: { property_id: id }, header: { 'Idempotency-Key': key } } })),
      (answer) => ({ kind: 'renewed', expiresAt: answer.owner_view?.expires_at ?? null }),
    );
  }

  async function resubmit() {
    await run(
      `resubmit:${version}`,
      (key) =>
        call(
          api!.POST('/properties/{property_id}/resubmit', {
            params: { path: { property_id: id }, header: { 'Idempotency-Key': key } },
            body: { document_ids: [], version },
          }),
        ),
      () => ({ kind: 'resubmitted' }),
    );
  }

  const targets = statusTargetsFor(detail.listing_type);
  const priceNeeded = target !== null && needsSalePrice(detail.listed_via, target);
  const priceInvalid = priceNeeded && price.trim() !== '' && salePrice(price) === null;

  return (
    <article className="listing-manage" aria-labelledby="manage-title">
      {back}
      <p className="hint">{t.title}</p>
      <h1 id="manage-title">{detail.title}</h1>
      <p className="listing-manage__chips">
        <span className={`state-chip state-chip--${stageTone(stage)}`}>{texts.workspace.stages[stage]}</span>
        {change === 'pending' && <span className="state-chip state-chip--pending">{texts.workspace.listings.changeInReview}</span>}
        {change === 'refused' && <span className="state-chip state-chip--danger">{texts.workspace.listings.changeRefused}</span>}
      </p>

      {/* Always on the page, so the text put into it is announced. */}
      <div className="status-slot" role="status">
        {done && <p className="notice">{doneText(done, t, (iso) => formatDay(iso, locale))}</p>}
      </div>
      {problem && (
        <p className="notice notice--error" role="alert">
          {t.problems[problem]}
        </p>
      )}
      {listing.isError && (
        // A read again that failed: what is shown is the last answer.
        <div className="notice notice--error">
          <p>{t.loadError}</p>
          <button type="button" className="button button--secondary" onClick={() => void listing.refetch()}>
            {t.retry}
          </button>
        </div>
      )}

      {change === 'pending' && <p className="notice">{t.changeInReview}</p>}
      {change === 'refused' && <p className="notice notice--error">{t.changeRefused}</p>}
      {reason && (
        <div className="notice notice--error">
          <p>
            <strong>{t.reasonTitle}</strong>
          </p>
          <p>{reason}</p>
        </div>
      )}
      {refused.length > 0 && (
        <section aria-labelledby="manage-documents">
          <h2 id="manage-documents">{t.documentsTitle}</h2>
          <ul>
            {refused.map((document) => (
              <li key={document.id}>
                {texts.documents.types[document.doc_type as keyof Messages['documents']['types']] ?? ''}
                {reasonLabel(document.rejection_reason_code) ? `: ${reasonLabel(document.rejection_reason_code)}` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="manage-details">
        <h2 id="manage-details">{t.details}</h2>
        <dl className="listing-manage__facts">
          <dt>{t.price}</dt>
          <dd>{formatPrice(detail.price, locale)}</dd>
          <dt>{t.type}</dt>
          <dd>{type}</dd>
          <dt>{t.location}</dt>
          <dd>{location}</dd>
          {view.unit_ref && (
            <>
              <dt>{t.unitRef}</dt>
              <dd>{view.unit_ref}</dd>
            </>
          )}
          {view.expires_at && (stage === 'live' || stage === 'expired') && (
            <>
              <dt>{texts.workspace.listings.columns.expires}</dt>
              <dd>{formatDay(view.expires_at, locale)}</dd>
            </>
          )}
          {typeof view.lead_count_30d === 'number' && stage === 'live' && (
            <>
              <dt>{texts.workspace.listings.columns.leads}</dt>
              <dd>{formatCount(view.lead_count_30d, locale)}</dd>
            </>
          )}
        </dl>
        {view.sale && (
          <p className="notice">{view.sale.state === 'confirmed' ? t.saleConfirmed.replace('{price}', formatPrice(view.sale.sold_price, locale)) : t.saleAwaiting}</p>
        )}
        {stage === 'live' && (
          <p>
            <a href={`/${locale}/properties/${detail.id}`}>{t.viewPublic}</a>
          </p>
        )}
      </section>

      <section aria-labelledby="manage-actions">
        <h2 id="manage-actions">{t.actions}</h2>
        {stage === 'inReview' ? (
          <p className="hint">{t.inReviewNote}</p>
        ) : actions.length === 0 ? (
          <p className="hint">{t.noActions}</p>
        ) : (
          <div className="actions">
            {actions.includes('edit') && (
              <a className="button button--secondary" href={`/${locale}/workspace/listings/${id}/edit`}>
                {t.edit}
              </a>
            )}
            {actions.includes('availability') && (
              <a className="button button--secondary" href={`/${locale}/workspace/listings/${id}/availability`}>
                {t.availability}
              </a>
            )}
            {actions.includes('markAs') && (
              <button type="button" className="button button--secondary" disabled={busy} onClick={openMarkAs}>
                {t.markAs}
              </button>
            )}
            {actions.includes('renew') && (
              <button type="button" className="button button--secondary" disabled={busy} onClick={() => renewDialog.current?.showModal()}>
                {t.renew}
              </button>
            )}
          </div>
        )}
        {actions.includes('resubmit') && (
          <div className="listing-manage__resubmit">
            <p className="hint">{t.resubmitNote}</p>
            {refused.length > 0 && <p className="hint">{t.resubmitDocsNeeded}</p>}
            <button type="button" className="button" disabled={busy || refused.length > 0} onClick={() => void resubmit()}>
              {busy ? t.sending : t.resubmit}
            </button>
          </div>
        )}
      </section>

      <dialog ref={markDialog} className="confirm-dialog" aria-labelledby="mark-title">
        <form onSubmit={(event) => void confirmMarkAs(event)}>
          <fieldset className="choice-group">
            <legend id="mark-title">{t.markAsTitle}</legend>
            {targets.map((option) => (
              <label key={option} className="field field--check">
                <input type="radio" name="status" value={option} checked={target === option} onChange={() => setTarget(option)} />
                {t.targets[option]}
              </label>
            ))}
          </fieldset>
          {priceNeeded && (
            <label className="field">
              {t.salePriceLabel}
              <input
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={price}
                aria-invalid={priceInvalid || undefined}
                aria-describedby="sale-price-help"
                onChange={(event) => setPrice(event.target.value)}
              />
              <span id="sale-price-help" className="hint">
                {priceInvalid ? t.salePriceInvalid : t.salePriceHelp}
              </span>
            </label>
          )}
          <p>{t.markConfirmBody}</p>
          <div className="actions">
            <button type="submit" className="button" disabled={!target || busy || (priceNeeded && salePrice(price) === null)}>
              {t.confirm}
            </button>
            <button type="button" className="button button--secondary" onClick={() => markDialog.current?.close()}>
              {t.cancel}
            </button>
          </div>
        </form>
      </dialog>

      <dialog ref={renewDialog} className="confirm-dialog" aria-labelledby="renew-title" aria-describedby="renew-body">
        <h2 id="renew-title">{t.renewTitle}</h2>
        <p id="renew-body">{t.renewBody}</p>
        <div className="actions">
          <button type="button" className="button" disabled={busy} onClick={() => void confirmRenew()}>
            {t.renew}
          </button>
          <button type="button" className="button button--secondary" onClick={() => renewDialog.current?.close()}>
            {t.cancel}
          </button>
        </div>
      </dialog>
    </article>
  );
}
