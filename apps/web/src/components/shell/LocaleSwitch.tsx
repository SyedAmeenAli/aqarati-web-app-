'use client';

import { usePathname } from 'next/navigation';
import { LOCALE_COOKIE, type Locale } from '../../lib/locale';

const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

/** Saves the choice for the / redirect (proxy.ts). Written by the browser only: the server never sets a cookie. */
export function saveChoice(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=${ONE_YEAR_SECONDS}; SameSite=Lax; Secure`;
}

/** The same page in the other language. A link in the header; a button in the footer, so the page has one link. */
export function LocaleSwitch({ locale, label, variant = 'link', className }: { locale: Locale; label: string; variant?: 'link' | 'button'; className?: string }) {
  const other: Locale = locale === 'en' ? 'ar' : 'en';
  const rest = (usePathname() ?? `/${locale}`).replace(/^\/(en|ar)(?=\/|$)/, '');
  const href = `/${other}${rest}`;
  if (variant === 'button') {
    return (
      <button
        type="button"
        className={className}
        lang={other}
        onClick={() => {
          saveChoice(other);
          // A full page load on purpose, as every public link: the CDN keeps whole pages per path.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.assign(href);
        }}
      >
        {label}
      </button>
    );
  }
  return (
    <a className={className} href={href} lang={other} hrefLang={other} onClick={() => saveChoice(other)}>
      {label}
    </a>
  );
}
