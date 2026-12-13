import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AccountView } from '../../../../src/features/account/AccountView';
import { isLocale } from '../../../../src/lib/locale';
import { messages } from '../../../../src/lib/messages';
import { noticeFrom } from '../../../../src/state/guards';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ notice?: string | string[] }> };

export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).account.title } : {};
}

/** The account (W5). ?notice= names a message from a fixed list (redirects from the guards, a confirmed number). */
export default async function AccountPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { notice } = await searchParams;
  return <AccountView notice={noticeFrom(typeof notice === 'string' ? notice : null)} />;
}
