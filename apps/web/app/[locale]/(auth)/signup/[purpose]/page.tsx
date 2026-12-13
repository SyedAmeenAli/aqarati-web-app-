import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Icon } from '../../../../../src/components/shell/Icon';
import { SocialButtons } from '../../../../../src/features/account/SocialButtons';
import { LazySignUpForm } from '../../../../../src/features/onboarding/LazySignUpForm';
import { PURPOSE_ICON } from '../../../../../src/features/onboarding/PurposePicker';
import { SignupFrame } from '../../../../../src/features/onboarding/SignupFrame';
import { purposeFromSlug } from '../../../../../src/features/onboarding/rules';
import { socialButtonsShown } from '../../../../../src/features/onboarding/social';
import { isLocale } from '../../../../../src/lib/locale';
import { messages } from '../../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string; purpose: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, purpose: slug } = await params;
  const purpose = purposeFromSlug(slug);
  return isLocale(locale) && purpose ? { title: messages(locale).onboarding.purposes[purpose].title } : {};
}

/** Sign-up step 2: the form of one of the six paths; any other slug is a 404. */
export default async function SignUpPathPage({ params }: Props) {
  const { locale, purpose: slug } = await params;
  const purpose = purposeFromSlug(slug);
  if (!isLocale(locale) || !purpose) notFound();
  const all = messages(locale).onboarding;
  const t = all.purposes[purpose];
  return (
    <SignupFrame locale={locale}>
      <section className="signup-step" aria-labelledby="signup-title">
        <h1 id="signup-title">{all.split.title}</h1>
        <p className="signup-step__lead">{all.split.subtitle}</p>
        <div className="signup-chosen">
          <span className="signup-chosen__icon">
            <Icon name={PURPOSE_ICON[purpose]} />
          </span>
          <span className="signup-chosen__text">
            <strong>{t.title}</strong>
            <span>{t.subtitle}</span>
          </span>
          <Link prefetch={false} className="signup-chosen__change" href={`/${locale}/signup`}>
            {all.split.change}
          </Link>
        </div>
        <LazySignUpForm purpose={purpose} />
        {socialButtonsShown(purpose) ? <SocialButtons next={null} /> : null}
        <p className="signup-step__alt">
          {all.picker.haveAccount} <Link prefetch={false} href={`/${locale}/sign-in`}>{all.picker.signIn}</Link>
        </p>
      </section>
    </SignupFrame>
  );
}
