'use client';

import { useContext } from 'react';
import { ReportContext } from './report-context';

/** Report on one public review row: a sign-in link signed out; signed in a button, "Your review" or "Reported". */
export function ReportLink({ reviewId, name, href, label, signInLabel }: { reviewId: string; name: string; href: string; label: string; signInLabel: string }) {
  const session = useContext(ReportContext);
  if (!session) {
    return (
      <a className="review__report" href={href} aria-label={signInLabel}>
        {label}
      </a>
    );
  }
  const t = session.texts;
  if (session.mine.has(reviewId)) return <span className="review__report review__report--note">{t.yours}</span>;
  if (session.reported.has(reviewId)) return <span className="review__report review__report--note">{t.reported}</span>;
  return (
    <button type="button" className="review__report" aria-label={t.reportFor.replace('{name}', name)} onClick={() => session.open({ id: reviewId, name })}>
      {t.report}
    </button>
  );
}
