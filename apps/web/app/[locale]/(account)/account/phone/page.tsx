import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PhoneChangeView } from '../../../../../src/features/account/PhoneChangeView';
import { isLocale } from '../../../../../src/lib/locale';
import { messages } from '../../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).phoneChange.title } : {};
}

/** A new phone number, confirmed with a code (W5). */
export default async function PhoneChangePage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <PhoneChangeView />;
}
