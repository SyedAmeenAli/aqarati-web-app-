// Waits from the API (Retry-After) as text, shared by the phone code and invitation pages. Kept apart from otp.ts
// and digits.ts: the invitation page would otherwise share them with its lazy sign-up form and get a second copy
// of that chunk.
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';

/** A number in the page's digits: Arabic-Indic in Arabic. */
export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale === 'ar' ? 'ar-OM-u-nu-arab' : 'en').format(value);
}

/** "45 seconds" or "10 minutes" in the page's language and digits (the wait texts of messages.onboarding.otp). */
export function duration(seconds: number, locale: Locale, t: Pick<Messages['onboarding']['otp'], 'seconds' | 'minutes'>): string {
  const minutes = seconds >= 60;
  const count = minutes ? Math.ceil(seconds / 60) : Math.max(0, Math.ceil(seconds));
  const forms = minutes ? t.minutes : t.seconds;
  return forms[new Intl.PluralRules(locale).select(count) as keyof typeof forms].replace('{count}', formatNumber(count, locale));
}
