import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProjectForm } from '../../../../../../src/features/workspace/projects/ProjectForm';
import { isLocale } from '../../../../../../src/lib/locale';
import { messages } from '../../../../../../src/lib/messages';
import { mapsBrowserKey } from '../../../../../../src/lib/public-config';

type Props = { params: Promise<{ locale: string; id: string }> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).workspace.projects.editTitle } : {};
}

/** One of the caller's projects and its edit (W6), read in the browser among GET /me/projects. */
export default async function ProjectPage({ params }: Props) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !UUID.test(id)) notFound();
  return <ProjectForm id={id.toLowerCase()} mapsKey={mapsBrowserKey()} />;
}
