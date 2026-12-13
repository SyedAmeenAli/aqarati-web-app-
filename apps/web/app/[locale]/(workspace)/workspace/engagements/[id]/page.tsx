import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EngagementView } from '../../../../../../src/features/workspace/engagements/EngagementView';
import { isUuid } from '../../../../../../src/lib/lookup';
import { isLocale } from '../../../../../../src/lib/locale';
import { messages } from '../../../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).workspace.engagements.detailTitle } : {};
}

/**
 * One engagement of the caller's company (W6), as the professional: found among GET /me/engagements?as=professional
 * (no single GET), with its actions. The client's own view is /<l>/engagements/<id> (T324). A malformed id never reaches the API.
 */
export default async function Page({ params }: Props) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !isUuid(id)) notFound();
  return <EngagementView id={id.toLowerCase()} />;
}
