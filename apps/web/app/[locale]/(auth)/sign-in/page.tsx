import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SignupFrame } from '../../../../src/features/onboarding/SignupFrame';
import { DemoAccounts } from '../../../../src/demo/DemoAccounts';
import { SignInForm } from '../../../../src/features/account/SignInForm';
import { isLocale } from '../../../../src/lib/locale';
import { messages } from '../../../../src/lib/messages';
import { safeReturnPath } from '../../../../src/state/guards';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ next?: string | string[] }> };

export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).signIn.title } : {};
}

/** ?next= is kept only when it is a page of this site in the same language. */
export default async function SignInPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { next } = await searchParams;
  return (
    <SignupFrame locale={locale} variant="signIn">
      <div className="signup-step">
        <SignInForm next={safeReturnPath(typeof next === 'string' ? next : null, locale)} />
        <DemoAccounts />
      </div>
    </SignupFrame>
  );
}
