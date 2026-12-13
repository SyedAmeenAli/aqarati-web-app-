import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BookingView } from '../../../../../../src/features/workspace/bookings/BookingView';
import { isUuid } from '../../../../../../src/lib/lookup';
import { isLocale } from '../../../../../../src/lib/locale';
import { messages } from '../../../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).workspace.bookings.detailTitle } : {};
}

/**
 * One booking of the caller's maintenance company (W6), as the provider: found among GET /me/bookings?as=provider
 * (no single GET), with its actions. The requester's own view is /<l>/bookings/<id> (T324). A malformed id never reaches the API.
 */
export default async function Page({ params }: Props) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !isUuid(id)) notFound();
  return <BookingView id={id.toLowerCase()} />;
}
