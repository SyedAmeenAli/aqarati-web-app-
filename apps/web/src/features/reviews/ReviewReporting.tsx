'use client';

import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import type { PublicConfig } from '../../lib/public-config';
import { ReportContext, type ReportSessionValue } from './report-context';

// The session part loads only when the browser is idle, as its own chunk (as the contact actions).
const ReportSession = lazy(() => import('./ReportSession').then((module) => ({ default: module.ReportSession })));

/** The public review lists of a page, with Report for a signed-in visitor (the rows read ReportContext). */
export function ReviewReporting({ locale, config, texts, children }: { locale: Locale; config: PublicConfig; texts: Messages['reviewReport']; children: ReactNode }) {
  const [load, setLoad] = useState(false);
  const [value, setValue] = useState<ReportSessionValue | null>(null);
  useEffect(() => {
    if (!config.firebase || !config.apiBaseUrl) return;
    const start = () => setLoad(true);
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(start, { timeout: 3000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(start, 1500);
    return () => window.clearTimeout(id);
  }, [config]);
  return (
    <ReportContext.Provider value={value}>
      {children}
      {load ? (
        <Suspense fallback={null}>
          <ReportSession locale={locale} config={config} texts={texts} onChange={setValue} />
        </Suspense>
      ) : null}
    </ReportContext.Provider>
  );
}
