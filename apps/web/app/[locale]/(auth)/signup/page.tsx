import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SignupFrame } from '../../../../src/features/onboarding/SignupFrame';
import { PurposePicker } from '../../../../src/features/onboarding/PurposePicker';
import { isLocale } from '../../../../src/lib/locale';
import { messages } from '../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).onboarding.picker.title } : {};
}

/** Sign-up step 1: the purpose. */
export default async function SignUpPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <SignupFrame locale={locale}>
      <PurposePicker locale={locale} />
    </SignupFrame>
  );
}
