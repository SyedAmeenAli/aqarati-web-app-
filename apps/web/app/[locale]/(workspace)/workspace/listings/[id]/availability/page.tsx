import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AvailabilityView } from '../../../../../../../src/features/workspace/listings/AvailabilityView';
import { isLocale } from '../../../../../../../src/lib/locale';
import { messages } from '../../../../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string; id: string }> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).workspace.availability.title } : {};
}

/** The viewing times of one of the caller's listings (W6), in Muscat time, read in the browser. */
export default async function AvailabilityPage({ params }: Props) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !UUID.test(id)) notFound();
  return <AvailabilityView id={id.toLowerCase()} />;
}
