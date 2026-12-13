'use client';

import { useEffect, useState } from 'react';
import { markNoticeSeen, noticeSeen } from '../../platform/notice-flag';

/** First-visit storage notice (no tracking, no consent banner needed). Rendered only in the browser. */
export function StorageNotice({ label, text, close }: { label: string; text: string; close: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    // After the first paint: the server cannot know the flag, and the notice must not shift the page.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads browser storage once after mount
    if (!noticeSeen()) setOpen(true);
  }, []);
  if (!open) return null;
  return (
    <section className="storage-notice" aria-label={label}>
      <p>{text}</p>
      <button
        type="button"
        className="button button--secondary"
        onClick={() => {
          markNoticeSeen();
          setOpen(false);
        }}
      >
        {close}
      </button>
    </section>
  );
}
