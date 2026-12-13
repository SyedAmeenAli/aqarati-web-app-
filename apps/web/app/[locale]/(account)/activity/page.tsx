import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ActivityView } from '../../../../src/features/activity/ActivityView';
import { tabFrom } from '../../../../src/features/activity/model';
import { isLocale } from '../../../../src/lib/locale';
import { messages } from '../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ tab?: string | string[] }> };

export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).activity.title } : {};
}

/** Activity (W5): viewings, bookings, engagements and reviews. ?tab= names a tab from a fixed list. */
export default async function ActivityPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { tab } = await searchParams;
  return <ActivityView initialTab={tabFrom(typeof tab === 'string' ? tab : null)} />;
}
