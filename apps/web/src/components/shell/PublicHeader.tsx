import type { Locale } from '../../lib/locale';
import { messages } from '../../lib/messages';
import { publicConfig } from '../../lib/public-config';
import { AccountEntry } from './AccountEntry';
import { Icon } from './Icon';
import { LocaleSwitch } from './LocaleSwitch';
import { NavLinks } from './NavLinks';
import { SearchShortcut } from './SearchShortcut';

/** Section links of the public pages (top bar on desktops, drawer below 1024 px). */
function sectionLinks(locale: Locale) {
  const t = messages(locale).shell;
  return [
    { href: `/${locale}/properties?listing_type=buy`, label: t.buy },
    { href: `/${locale}/properties?listing_type=rent`, label: t.rent },
    { href: `/${locale}/professionals?type=development`, label: t.developments },
    { href: `/${locale}/brokers`, label: t.professionals },
    { href: `/${locale}/maintenance`, label: t.maintenance },
  ];
}

function SearchForm({ locale, id }: { locale: Locale; id: string }) {
  const t = messages(locale).shell;
  return (
    <form className="site-search" role="search" action={`/${locale}/search`} method="get">
      <label className="visually-hidden" htmlFor={id}>
        {t.search}
      </label>
      <input id={id} type="search" name="q" placeholder={t.search} maxLength={100} />
      <button type="submit" className="site-search__button">
        <Icon name="search" />
        <span className="visually-hidden">{t.searchButton}</span>
      </button>
    </form>
  );
}

/**
 * Header of the public pages: logo, section links and search on desktops (>= 1024 px), a drawer below that, the
 * language switch and Sign in (or the account menu) everywhere. The HTML is the same for every visitor.
 */
export function PublicHeader({ locale }: { locale: Locale }) {
  const { header, shell: t } = messages(locale);
  const links = sectionLinks(locale);
  return (
    <header className="site-header">
      <a className="site-header__home" href={`/${locale}`} aria-label={header.brand}>
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG logo; next/image adds an inline style the CSP blocks */}
        <img className="site-header__mark" src="/brand/logo-mark-h.svg" alt="" width={61} height={38} />
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG logo */}
        <img className="site-header__wordmark" src="/brand/logo-text-h.svg" alt="" width={104} height={34} />
      </a>
      <nav className="site-nav" aria-label={t.mainNav}>
        <NavLinks links={links} />
      </nav>
      <div className="site-header__search">
        <SearchForm locale={locale} id="site-search-top" />
      </div>
      <div className="site-header__tools">
        <span className="site-header__languages">
          {locale === 'en' ? <span aria-current="true">EN</span> : <LocaleSwitch locale="ar" label="EN" />}
          {locale === 'ar' ? <span aria-current="true" lang="ar">عربي</span> : <LocaleSwitch locale="en" label="عربي" />}
        </span>
        <AccountEntry
          locale={locale}
          config={publicConfig()}
          texts={{ signIn: t.signIn, account: t.account, accountMenu: t.accountMenu, signOut: t.signOut, createAccount: t.createAccount }}
        />
      </div>
      <details className="site-drawer">
        <summary>
          <Icon name="menu" />
          <span>{t.menu}</span>
        </summary>
        <div className="site-drawer__panel">
          <SearchForm locale={locale} id="site-search-drawer" />
          <nav aria-label={t.menu}>
            <ul>
              {links.map(({ href, label }) => (
                <li key={href}>
                  <a href={href}>{label}</a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </details>
      <SearchShortcut />
    </header>
  );
}
