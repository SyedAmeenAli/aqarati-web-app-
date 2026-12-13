import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HomeView } from '../../../../src/features/home/HomeView';
import { isLocale } from '../../../../src/lib/locale';
import { messages } from '../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).onboarding.next.homeTitle } : {};
}

/** The role-aware home (W5): zones as the app's home, rendered in the browser from GET /me. */
export default async function HomePage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <HomeView />;
}
