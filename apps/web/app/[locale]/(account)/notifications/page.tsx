import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { NotificationsView } from '../../../../src/features/notifications/NotificationsView';
import { isLocale } from '../../../../src/lib/locale';
import { messages } from '../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).notifications.title } : {};
}

/** Notifications (W5): the inbox and the notification preferences. */
export default async function NotificationsPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <NotificationsView />;
}
