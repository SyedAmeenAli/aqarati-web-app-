'use client';

import { useQueryClient, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { useState } from 'react';
import { actionProblemOf, type ActionProblem } from './business';

type Kind = 'engagements' | 'bookings';

const same = (a: QueryKey, b: QueryKey) => JSON.stringify(a) === JSON.stringify(b);

/**
 * After an action, every list of that kind is read again: the workspace lists (['engagements'] / ['bookings'] and
 * below, not the single items ['<kind>', 'one', id]) and the client's own list on the activity page
 * (['activity', kind]). The item itself was replaced by the answer; it is read again only when it changed meanwhile
 * or is gone.
 */
export function refreshAfterAction(client: QueryClient, itemKey: QueryKey, kind: Kind, problem: ActionProblem | null) {
  const itemToo = problem === 'changed' || problem === 'gone';
  return Promise.all([
    client.invalidateQueries({ queryKey: [kind], predicate: (query) => query.queryKey[1] !== 'one' || (itemToo && same(query.queryKey, itemKey)) }),
    client.invalidateQueries({ queryKey: ['activity', kind] }),
  ]);
}

/**
 * One action on one engagement or booking (PATCH, no Idempotency-Key in the contract): one call at a time; the answer
 * replaces the item and the lists are read again. ILLEGAL_TRANSITION (the item changed meanwhile, e.g. it was
 * cancelled) reads the item again and says so.
 */
export function useItemAction<T, A extends string>(itemKey: QueryKey, kind: Kind) {
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<A | null>(null);
  const [problem, setProblem] = useState<ActionProblem | null>(null);

  async function run(action: A, send: () => Promise<T>) {
    if (busy) return;
    setBusy(true);
    setDone(null);
    setProblem(null);
    let found: ActionProblem | null = null;
    try {
      const answer = await send();
      client.setQueryData(itemKey, answer);
      setDone(action);
    } catch (error) {
      found = actionProblemOf(error);
      setProblem(found);
    } finally {
      void refreshAfterAction(client, itemKey, kind, found);
      setBusy(false);
    }
  }

  return { busy, done, problem, run };
}
