import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BookingsView } from '../../../../../src/features/workspace/bookings/BookingsView';
import { bookingFilterFrom } from '../../../../../src/features/workspace/bookings/model';
import { isLocale } from '../../../../../src/lib/locale';
import { messages } from '../../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).workspace.bookings.title } : {};
}

/** Provider bookings (W6): rendered in the browser with the user's token; ?state= picks a chip (fixed list). */
export default async function Page({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { state } = await searchParams;
  return <BookingsView filter={bookingFilterFrom(typeof state === 'string' ? state : null)} />;
}
