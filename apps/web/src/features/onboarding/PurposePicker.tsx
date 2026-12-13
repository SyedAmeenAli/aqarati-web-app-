import Link from 'next/link';
import type { Locale } from '../../lib/locale';
import { messages } from '../../lib/messages';
import { Icon } from '../../components/shell/Icon';
import { PURPOSE_SLUG, PURPOSES } from './rules';

export const PURPOSE_ICON: Record<(typeof PURPOSES)[number], string> = {
  user_to_shop: 'sunrise',
  real_estate_agent: 'wrench',
  construction_company: 'construction',
  development_company: 'sun',
  architecture_firm: 'interior',
  interior_exterior_design: 'interior',
};

/**
 * Step 1 of sign-up: the six purposes with equal weight, in the mobile app's order. Only links: nothing is sent.
 * Auth pages render per request, so links do not prefetch them (each prefetch is a request to the host).
 */
export function PurposePicker({ locale }: { locale: Locale }) {
  const t = messages(locale).onboarding;
  return (
    <section className="signup-step" aria-labelledby="signup-title">
      <h1 id="signup-title">{t.split.title}</h1>
      <p className="signup-step__lead">{t.split.subtitle}</p>
      <h2 className="signup-step__label">{t.picker.title}</h2>
      <ul className="purposes">
        {PURPOSES.map((purpose) => (
          <li key={purpose}>
            <Link prefetch={false} className="purpose" href={`/${locale}/signup/${PURPOSE_SLUG[purpose]}`}>
              <span className="purpose__icon">
                <Icon name={PURPOSE_ICON[purpose]} />
              </span>
              <span className="purpose__title">{t.purposes[purpose].title}</span>
              <span className="purpose__text">{t.purposes[purpose].description}</span>
              <span className="purpose__go">
                <Icon name="arrow" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="signup-step__alt">
        {t.picker.haveAccount} <Link prefetch={false} href={`/${locale}/sign-in`}>{t.picker.signIn}</Link>
      </p>
    </section>
  );
}
