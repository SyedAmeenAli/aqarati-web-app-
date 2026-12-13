import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ListingForm } from '../../../../../../src/features/workspace/listings/ListingForm';
import { isLocale } from '../../../../../../src/lib/locale';
import { messages } from '../../../../../../src/lib/messages';
import { mapsBrowserKey } from '../../../../../../src/lib/public-config';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).workspace.listingForm.newTitle } : {};
}

/** A new listing (W6), step by step, sent for review from the browser. */
export default async function NewListingPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <ListingForm id={null} mapsKey={mapsBrowserKey()} />;
}
