'use client';

import { useState } from 'react';

/**
 * Share the page: the system share sheet (Web Share API) where there is one, otherwise the link is copied. Shares
 * this page's own URL only.
 */
export function ShareButton({ title, texts }: { title: string; texts: { share: string; linkCopied: string; copyFailed: string } }) {
  const [message, setMessage] = useState('');
  const share = async () => {
    const url = window.location.href.split('#')[0]!;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        // The visitor closed the sheet: nothing to say.
        if ((error as { name?: string }).name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setMessage(texts.linkCopied);
    } catch {
      setMessage(texts.copyFailed);
    }
  };
  return (
    <span className="share">
      <button type="button" className="button button--secondary" onClick={() => void share()}>
        {texts.share}
      </button>
      <span className="share__status" role="status">
        {message}
      </span>
    </span>
  );
}
