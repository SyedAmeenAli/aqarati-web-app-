import type { Locale } from '../../lib/locale';
import { messages } from '../../lib/messages';
import { LocaleSwitch } from './LocaleSwitch';

export function PublicFooter({ locale }: { locale: Locale }) {
  const { header, shell: t } = messages(locale);
  const explore = [
    { href: `/${locale}/properties`, label: t.properties },
    { href: `/${locale}/development`, label: t.development },
    { href: `/${locale}/maintenance`, label: t.maintenance },
    { href: `/${locale}/brokers`, label: t.brokers },
  ];
  return (
    <footer className="site-footer">
      <div className="site-footer__brand">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG; next/image adds an inline style the CSP blocks */}
        <img className="site-footer__mark" src="/brand/logo-mark-h.svg" alt="" width={61} height={38} />
        {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG */}
        <img className="site-footer__wordmark" src="/brand/logo-text-h.svg" alt={header.brand} width={104} height={34} />
        <p className="site-footer__tagline">{t.tagline}</p>
      </div>
      <nav className="site-footer__explore" aria-label={header.brand}>
        <h2 className="site-footer__heading">{t.exploreHeading}</h2>
        <ul>
          {explore.map((link) => (
            <li key={link.href}>
              <a href={link.href}>{link.label}</a>
            </li>
          ))}
        </ul>
      </nav>
      <nav aria-label={t.footerNav}>
        <h2 className="site-footer__heading">{t.companyHeading}</h2>
        <ul>
          <li>
            <a href={`/${locale}/about-us`}>{t.about}</a>
          </li>
          <li>
            <a href={`/${locale}/legal/terms`}>{t.terms}</a>
          </li>
          <li>
            <a href={`/${locale}/legal/privacy`}>{t.privacy}</a>
          </li>
        </ul>
      </nav>
      <p className="site-footer__language">
        <span>{t.language}: </span>
        <LocaleSwitch className="link-button" locale={locale} label={header.otherLanguage} variant="button" />
      </p>
    </footer>
  );
}
