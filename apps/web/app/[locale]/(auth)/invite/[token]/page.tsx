import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SignupFrame } from '../../../../../src/features/onboarding/SignupFrame';
import { InvitationView } from '../../../../../src/features/onboarding/InvitationView';
import { isLocale } from '../../../../../src/lib/locale';
import { messages } from '../../../../../src/lib/messages';

type Props = { params: Promise<{ locale: string; token: string }> };

// The token is a secret: no Referer header carries this URL to another request.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return { referrer: 'no-referrer', ...(isLocale(locale) ? { title: messages(locale).onboarding.invite.title } : {}) };
}

/** An invitation link. The page is never cached; only the browser sends the token, to the API. */
export default async function InvitePage({ params }: Props) {
  const { locale, token } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <SignupFrame locale={locale} variant="signIn">
      <div className="signup-step">
        <InvitationView token={token} />
      </div>
    </SignupFrame>
  );
}
