import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ListingManageView } from '../../../../../../src/features/workspace/listings/ListingManageView';
import { isLocale } from '../../../../../../src/lib/locale';
import { messages } from '../../../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string; id: string }> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).workspace.manage.title } : {};
}

/** One of the caller's listings and its actions (W6), read in the browser in owner scope. */
export default async function ListingManagePage({ params }: Props) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !UUID.test(id)) notFound();
  return <ListingManageView id={id.toLowerCase()} />;
}
