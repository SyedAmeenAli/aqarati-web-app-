import { formatPrice } from '../../lib/format';
import type { Locale } from '../../lib/locale';

/** An OMR amount (API Money string) with three decimals in the page language's digits. */
export function Price({ amount, locale, className }: { amount: string; locale: Locale; className?: string }) {
  return (
    <data className={className ? `price ${className}` : 'price'} value={amount}>
      <bdi>{formatPrice(amount, locale)}</bdi>
    </data>
  );
}
