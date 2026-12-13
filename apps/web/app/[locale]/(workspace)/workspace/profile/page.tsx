import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProfileView } from '../../../../../src/features/workspace/profile/ProfileView';
import { isLocale } from '../../../../../src/lib/locale';
import { messages } from '../../../../../src/lib/messages';
import { mapsBrowserKey } from '../../../../../src/lib/public-config';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).workspace.profile.title } : {};
}

/** The company profile (W6), read and changed in the browser with the user's token. */
export default async function ProfilePage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <ProfileView mapsKey={mapsBrowserKey()} />;
}
