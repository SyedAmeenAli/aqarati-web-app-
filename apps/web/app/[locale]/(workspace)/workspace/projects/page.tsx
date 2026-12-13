import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProjectsView } from '../../../../../src/features/workspace/projects/ProjectsView';
import { projectFilterFrom } from '../../../../../src/features/workspace/projects/model';
import { isLocale } from '../../../../../src/lib/locale';
import { messages } from '../../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).workspace.projects.title } : {};
}

/** My projects (W6): rendered in the browser with the user's token; ?state= picks a chip (fixed list). */
export default async function Page({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { state } = await searchParams;
  return <ProjectsView filter={projectFilterFrom(typeof state === 'string' ? state : null)} />;
}
