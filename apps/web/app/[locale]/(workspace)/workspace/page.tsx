import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { WorkspaceHome } from '../../../../src/features/workspace/WorkspaceHome';
import { isLocale } from '../../../../src/lib/locale';
import { messages } from '../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).workspace.title } : {};
}

/** The business workspace: opens the account's first destination (W6); the layout's guards decide who sees it. */
export default async function WorkspacePage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <WorkspaceHome />;
}
