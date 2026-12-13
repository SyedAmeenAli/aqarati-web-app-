import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ReviewView } from '../../../../../src/features/reviews/ReviewView';
import { isUuid } from '../../../../../src/lib/lookup';
import { isLocale } from '../../../../../src/lib/locale';
import { messages } from '../../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string; id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).review.pageTitle } : {};
}

/**
 * The caller's own review (T324), read in the browser with the user's token: the target of Activity rows, of the notification links
 * (aqarati://reviews/<id>, src/features/notifications/deep-links.ts) and of emails. A malformed id never reaches the API.
 */
export default async function Page({ params, searchParams }: Props) {
  const { locale, id } = await params;
  // Activity's Edit link (?edit=1) opens the form at once.
  const edit = (await searchParams)['edit'] === '1';
  if (!isLocale(locale) || !isUuid(id)) notFound();
  return <ReviewView id={id.toLowerCase()} initialEdit={edit} />;
}
