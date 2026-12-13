'use client';

import { useQuery } from '@tanstack/react-query';
import { Fragment, useRef, useState } from 'react';
import { call } from '../../../api/client';
import { formatDay } from '../../../lib/format';
import { useSession } from '../../../state/session';
import { withoutContactDetails } from '../../professionals/text';
import { findInPages, stateName } from '../business';
import { businessKeys, Chip, LoadError, Loading } from '../parts';
import { useItemAction } from '../use-item-action';
import { engagementActions, engagementTone, type Engagement, type EngagementAction } from './model';

/**
 * One engagement of the company (/workspace/engagements/<id>), as the professional: the contract has no single GET, so
 * it is found among the caller's engagements as professional. The actions follow the state (updateEngagement). The
 * client's own view is /engagements/<id> (src/features/engagements, T324). The note is the client's own words: not
 * kept in memory once the page is left (gcTime 0).
 */
export function EngagementView({ id }: { id: string }) {
  const { state, store, locale, texts } = useSession();
  const t = texts.workspace.engagements;
  const common = texts.workspace.common;
  const api = store.api;
  const dialog = useRef<HTMLDialogElement>(null);
  const [asked, setAsked] = useState<EngagementAction | null>(null);
  const key = businessKeys.engagement(id);
  const item = useQuery({
    queryKey: key,
    queryFn: async () => {
      const found = await findInPages((cursor) => call(api!.GET('/me/engagements', { params: { query: { as: 'professional', limit: 100, ...(cursor ? { cursor } : {}) } } })), id);
      return found?.my_role === 'professional' ? found : null;
    },
    enabled: state.status === 'signedIn' && api !== null,
    gcTime: 0,
  });
  const action = useItemAction<Engagement, EngagementAction>(key, 'engagements');
  if (state.status !== 'signedIn') return null;
  if (item.isPending) return <Loading text={common.loading} />;
  if (item.isError && !item.data) return <LoadError title={common.loadError} retry={common.retry} onRetry={() => void item.refetch()} />;
  const engagement = item.data;
  const back = (
    <p>
      <a href={`/${locale}/workspace/engagements`}>{t.back}</a>
    </p>
  );
  if (!engagement) {
    return (
      <section aria-labelledby="engagement-title">
        {back}
        <h1 id="engagement-title">{t.notAvailable}</h1>
        <p>{t.notAvailableBody}</p>
      </section>
    );
  }
  const actions = engagementActions(engagement);
  const send = (chosen: EngagementAction) =>
    void action.run(chosen, () => call(api!.PATCH('/engagements/{engagement_id}', { params: { path: { engagement_id: id } }, body: { action: chosen } })));
  const ask = (chosen: EngagementAction) => {
    setAsked(chosen);
    dialog.current?.showModal();
  };
  const facts: [string, string][] = [
    [t.professional, withoutContactDetails(engagement.professional.name)],
    [t.client, withoutContactDetails(engagement.client.display_name)],
    [t.requestedOn, formatDay(engagement.created_at, locale)],
  ];
  if (engagement.state === 'requested') facts.push([t.expires, formatDay(engagement.expires_at, locale)]);
  if (engagement.confirmed_at) facts.push([t.confirmedOn, formatDay(engagement.confirmed_at, locale)]);
  if (engagement.review_until) facts.push([t.reviewUntilLabel, formatDay(engagement.review_until, locale)]);

  return (
    <article className="listing-manage" aria-labelledby="engagement-title">
      {back}
      <p className="hint">{t.detailTitle}</p>
      <h1 id="engagement-title">{withoutContactDetails(engagement.client.display_name)}</h1>
      <p className="listing-manage__chips">
        <Chip tone={engagementTone(engagement.state)}>{stateName(t.states, engagement.state, common.unknownState)}</Chip>
      </p>
      <div className="status-slot" role="status">
        {action.done && <p className="notice">{t.done[action.done]}</p>}
      </div>
      {action.problem && (
        <p className="notice notice--error" role="alert">
          {common.problems[action.problem]}
        </p>
      )}
      <dl className="listing-manage__facts">
        {facts.map(([label, value]) => (
          <Fragment key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </Fragment>
        ))}
      </dl>
      {engagement.note && (
        <section aria-labelledby="engagement-note">
          <h2 id="engagement-note">{t.note}</h2>
          <p>{engagement.note}</p>
        </section>
      )}
      <section aria-labelledby="engagement-actions">
        <h2 id="engagement-actions">{common.actions}</h2>
        {actions.length === 0 ? (
          <p className="hint">{common.noActions}</p>
        ) : (
          <div className="actions">
            {actions.map((chosen) => (
              <button
                key={chosen}
                type="button"
                className={chosen === 'confirm' ? 'button' : 'button button--secondary'}
                disabled={action.busy}
                onClick={() => (chosen === 'confirm' ? send(chosen) : ask(chosen))}
              >
                {t.actions[chosen]}
              </button>
            ))}
          </div>
        )}
      </section>
      <dialog ref={dialog} className="confirm-dialog" aria-labelledby="engagement-ask">
        <h2 id="engagement-ask">{asked ? t.ask[asked] : ''}</h2>
        <div className="actions">
          <button
            type="button"
            className="button"
            disabled={action.busy}
            onClick={() => {
              dialog.current?.close();
              if (asked) send(asked);
            }}
          >
            {asked ? t.actions[asked] : ''}
          </button>
          <button type="button" className="button button--secondary" onClick={() => dialog.current?.close()}>
            {common.keep}
          </button>
        </div>
      </dialog>
    </article>
  );
}
