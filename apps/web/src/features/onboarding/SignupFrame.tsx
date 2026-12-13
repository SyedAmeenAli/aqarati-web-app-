import type { ReactNode } from 'react';
import { Icon } from '../../components/shell/Icon';
import { LocaleSwitch } from '../../components/shell/LocaleSwitch';
import type { Locale } from '../../lib/locale';
import { messages } from '../../lib/messages';

const BENEFITS = [
  { key: 'explore', icon: 'home' },
  { key: 'connect', icon: 'agent' },
  { key: 'manage', icon: 'listings' },
] as const;

/**
 * The look of both sign-up steps: a photograph panel with the brand and what an account is for, and the warm form
 * panel with the language switch. Presentation only: the picker or the form is passed in unchanged.
 */
export function SignupFrame({ locale, variant = 'signup', children }: { locale: Locale; variant?: 'signup' | 'phone' | 'signIn'; children: ReactNode }) {
  const texts = messages(locale);
  const t = texts.onboarding.split;
  const copy = variant === 'phone' ? t.phone : variant === 'signIn' ? t.signIn : t;
  return (
    <div className="signup-split">
      <aside className="signup-visual">
        <a className="signup-visual__brand" href={`/${locale}`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG; next/image adds an inline style the CSP blocks */}
          <img className="signup-visual__mark" src="/brand/logo-mark-h.svg" alt="" width={61} height={38} />
          {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG, as above */}
          <img className="signup-visual__word" src="/brand/logo-text-h.svg" alt="" width={104} height={34} />
          <span className="visually-hidden">{texts.header.brand}</span>
        </a>
        <div className="signup-visual__copy">
          <p className="signup-visual__title">{copy.headline}</p>
          <p className="signup-visual__lead">{copy.lead}</p>
        </div>
        <ul className="signup-visual__benefits">
          {BENEFITS.map(({ key, icon }) => (
            <li key={key}>
              <span className="signup-visual__icon">
                <Icon name={icon} />
              </span>
              <span>
                <strong>{t.benefits[key].title}</strong>
                <span>{t.benefits[key].text}</span>
              </span>
            </li>
          ))}
        </ul>
      </aside>
      <div className="signup-panel">
        <div className="signup-panel__top">
          <LocaleSwitch className="signup-panel__language" locale={locale} label={texts.header.otherLanguage} />
        </div>
        <div className="signup-panel__body">{children}</div>
      </div>
    </div>
  );
}
