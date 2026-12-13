import type { ReactNode } from 'react';
import type { Locale } from '../lib/locale';
import { messages } from '../lib/messages';
import { LocaleSwitch } from './shell/LocaleSwitch';

/** The header of the session pages and the 404 page: the brand, the session's tools (children) and the language switch. */
export function BrandHeader({ locale, children }: { locale: Locale; children?: ReactNode }) {
  const { brand, otherLanguage } = messages(locale).header;
  return (
    <header className="brand-header">
      <a className="brand-header__home" href={`/${locale}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG; next/image adds an inline style the CSP blocks */}
        <img className="brand-header__mark" src="/brand/logo-mark-h.svg" alt="" width={61} height={38} />
        {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG, as above */}
        <img className="brand-header__wordmark" src="/brand/logo-text-h.svg" alt="" width={104} height={34} />
        <span className="visually-hidden">{brand}</span>
      </a>
      <div className="brand-header__tools">
        {children}
        <LocaleSwitch className="brand-header__language" locale={locale} label={otherLanguage} />
      </div>
    </header>
  );
}
