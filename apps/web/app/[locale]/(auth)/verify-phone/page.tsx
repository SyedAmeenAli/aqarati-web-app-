import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SignupFrame } from '../../../../src/features/onboarding/SignupFrame';
import { OtpForm } from '../../../../src/features/onboarding/OtpForm';
import { isLocale } from '../../../../src/lib/locale';
import { messages } from '../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).onboarding.otp.title } : {};
}

/** Phone verification of an account waiting for its code (otp_pending). */
export default async function VerifyPhonePage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <SignupFrame locale={locale} variant="phone">
      <OtpForm />
    </SignupFrame>
  );
}
