import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SignupFrame } from '../../../../src/features/onboarding/SignupFrame';
import { SuspendedView } from '../../../../src/features/account/SuspendedView';
import { isLocale } from '../../../../src/lib/locale';
import { messages } from '../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).suspended.title } : {};
}

export default async function AccountSuspendedPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <SignupFrame locale={locale} variant="signIn">
      <div className="signup-step">
        <SuspendedView />
      </div>
    </SignupFrame>
  );
}
