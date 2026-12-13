import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ListingForm } from '../../../../../../../src/features/workspace/listings/ListingForm';
import { isLocale } from '../../../../../../../src/lib/locale';
import { messages } from '../../../../../../../src/lib/messages';
import { mapsBrowserKey } from '../../../../../../../src/lib/public-config';

type Props = { params: Promise<{ locale: string; id: string }> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).workspace.listingForm.editTitle } : {};
}

/** A change of one of the caller's listings (W6): a live one gets a change set, its approved values stay. */
export default async function EditListingPage({ params }: Props) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !UUID.test(id)) notFound();
  return <ListingForm id={id.toLowerCase()} mapsKey={mapsBrowserKey()} />;
}
