'use client';

import { useEffect } from 'react';
import { isSearchShortcut } from '../../features/search/search';

const visible = (element: HTMLElement | null): element is HTMLElement => !!element && element.getClientRects().length > 0;

/**
 * "/" focuses search from anywhere on a public page, except while typing in a field: the search page's own field
 * when there is one, else the header field (desktops), else the drawer's (opening the drawer). Renders nothing.
 */
export function SearchShortcut() {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !isSearchShortcut(event)) return;
      const primary = document.querySelector<HTMLInputElement>('[data-search-primary]');
      const top = document.getElementById('site-search-top');
      let field: HTMLElement | null = visible(primary) ? primary : visible(top) ? top : null;
      if (!field) {
        const drawer = document.querySelector<HTMLDetailsElement>('.site-drawer');
        if (drawer) drawer.open = true;
        field = document.getElementById('site-search-drawer');
      }
      if (!field) return;
      event.preventDefault();
      field.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return null;
}
