import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DeleteAccountView } from '../../../../../src/features/account/DeleteAccountView';
import { isLocale } from '../../../../../src/lib/locale';
import { messages } from '../../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).deleteAccount.title } : {};
}

/** Deleting the account (W5): re-authentication, then the 30-day grace notice. */
export default async function DeleteAccountPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <DeleteAccountView />;
}
