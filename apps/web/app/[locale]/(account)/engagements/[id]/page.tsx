import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EngagementView } from '../../../../../src/features/engagements/EngagementView';
import { isUuid } from '../../../../../src/lib/lookup';
import { isLocale } from '../../../../../src/lib/locale';
import { messages } from '../../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).engagementPage.title } : {};
}

/**
 * One engagement the caller requested (T324), read in the browser with the user's token: the target of Activity rows, of the notification links
 * (aqarati://engagements/<id>, src/features/notifications/deep-links.ts) and of emails. A malformed id never reaches the API.
 */
export default async function Page({ params }: Props) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !isUuid(id)) notFound();
  return <EngagementView id={id.toLowerCase()} />;
}
