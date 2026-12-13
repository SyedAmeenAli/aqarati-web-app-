import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProjectForm } from '../../../../../../src/features/workspace/projects/ProjectForm';
import { isLocale } from '../../../../../../src/lib/locale';
import { messages } from '../../../../../../src/lib/messages';
import { mapsBrowserKey } from '../../../../../../src/lib/public-config';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).workspace.projects.newTitle } : {};
}

/** A new project (W6), sent for review from the browser. */
export default async function NewProjectPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <ProjectForm id={null} mapsKey={mapsBrowserKey()} />;
}
