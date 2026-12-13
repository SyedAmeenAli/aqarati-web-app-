import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ChatView } from '../../../../src/features/chat/ChatView';
import { isLocale } from '../../../../src/lib/locale';
import { messages } from '../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).chat.title } : {};
}

/** Messages: the conversations of the signed-in user, the same ones the phone app shows. */
export default async function MessagesPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <ChatView />;
}
