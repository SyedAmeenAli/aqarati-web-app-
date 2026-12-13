'use client';

import { createContext } from 'react';
import type { Messages } from '../../lib/messages';

/**
 * What a public review row needs to offer Report to a signed-in visitor (T324): the visitor's own reviews (no Report
 * on them), the reviews reported from this page (once per user), and the dialog. Null while signed out or not yet
 * known: the row keeps its sign-in link, so the server HTML is the same for every visitor.
 */
export interface ReportSessionValue {
  mine: ReadonlySet<string>;
  reported: ReadonlySet<string>;
  texts: Messages['reviewReport'];
  open: (review: { id: string; name: string }) => void;
}

export const ReportContext = createContext<ReportSessionValue | null>(null);
