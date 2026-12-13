'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Locale } from '../../lib/locale';
import { appliedHref, parseSearch } from './search';

/**
 * The filter form's frame: a side panel from 1024 px; below that a "Filters" button opens it as a drawer (600–1023 px)
 * or a bottom sheet (below 600 px), and Escape or "Close" shuts it, back on the button. Apply goes straight to the
 * clean URL of the chosen values (without JavaScript the form's GET and the page's redirect give the same URL).
 */
export function FilterPanel({ locale, texts, clear, children }: { locale: Locale; texts: { openFilters: string; closeFilters: string; filtersTitle: string }; clear?: { href: string; label: string }; children: ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLElement>('form select, form input:not([type="hidden"])')?.focus();
  }, [open]);

  const close = () => {
    setOpen(false);
    toggle.current?.focus();
  };

  const submit = (event: FormEvent<HTMLDivElement>) => {
    const form = event.target as HTMLFormElement;
    if (!(form instanceof HTMLFormElement)) return;
    event.preventDefault();
    const values = [...new FormData(form)].map(([name, value]) => [name, String(value)] as [string, string]);
    const current = parseSearch(Object.fromEntries(new URLSearchParams(window.location.search))).search;
    setOpen(false);
    router.push(appliedHref(locale, values, current));
  };

  return (
    <div className="filters-panel" data-open={open}>
      <button ref={toggle} type="button" className="button button--secondary filters-panel__toggle" aria-expanded={open} aria-controls="filters-panel" onClick={() => setOpen(!open)}>
        {texts.openFilters}
      </button>
      <div
        ref={panel}
        id="filters-panel"
        className="filters-panel__body"
        onSubmit={submit}
        onKeyDown={(event) => {
          if (open && event.key === 'Escape') close();
        }}
      >
        <div className="filters-panel__head">
          <h2 id="filters-title">{texts.filtersTitle}</h2>
          {clear ? (
            <a className="filters-panel__clear" href={clear.href}>
              {clear.label}
            </a>
          ) : null}
          <button type="button" className="button button--secondary button--small filters-panel__close" onClick={close}>
            {texts.closeFilters}
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
