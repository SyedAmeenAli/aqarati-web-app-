import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isViewingId } from '../../../../../src/features/viewings/model';
import { ViewingView } from '../../../../../src/features/viewings/ViewingView';
import { isLocale } from '../../../../../src/lib/locale';
import { messages } from '../../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).viewing.title } : {};
}

/**
 * One viewing of the caller (T323), read in the browser with the user's token: the target of Activity rows, of the
 * viewing notifications (aqarati://viewings/<id>, src/features/notifications/deep-links.ts) and of emails. A
 * malformed id never reaches the API.
 */
export default async function ViewingPage({ params }: Props) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !isViewingId(id)) notFound();
  return <ViewingView id={id.toLowerCase()} />;
}
