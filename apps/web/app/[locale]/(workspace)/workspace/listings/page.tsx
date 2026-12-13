import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ListingsView } from '../../../../../src/features/workspace/listings/ListingsView';
import { filterFrom } from '../../../../../src/features/workspace/listings/model';
import { isLocale } from '../../../../../src/lib/locale';
import { messages } from '../../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).workspace.listings.title } : {};
}

/** My listings (W6): the table renders in the browser from GET /me/properties; ?state= picks a chip (fixed list). */
export default async function ListingsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { state } = await searchParams;
  return <ListingsView filter={filterFrom(typeof state === 'string' ? state : null)} />;
}
