import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Icon } from '../../../../src/components/shell/Icon';
import { VerificationView } from '../../../../src/features/verification/VerificationView';
import { isLocale } from '../../../../src/lib/locale';
import { messages } from '../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: messages(locale).verification.title } : {};
}

/** The verification status (W4): documents, their review and the next step of each business role. */
export default async function VerificationPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = messages(locale).verification;
  return (
    <section className="verify" aria-labelledby="verification-title">
      <header className="verify__head">
        <span className="verify__badge">
          <Icon name="verified" />
        </span>
        <div>
          <h1 id="verification-title">{t.title}</h1>
          <p>{t.subtitle}</p>
        </div>
      </header>
      <VerificationView />
    </section>
  );
}
