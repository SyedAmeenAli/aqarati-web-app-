import { formatCount } from '../../lib/format';
import type { Locale } from '../../lib/locale';

/**
 * A 0–5 rating as stars, named for screen readers ("Rated 4.5 out of 5"): the stars themselves are hidden from
 * them. `label` holds {rating}.
 */
export function RatingStars({ rating, locale, label }: { rating: number; locale: Locale; label: string }) {
  const value = Math.max(0, Math.min(5, Math.round(rating * 2) / 2));
  const shown = value % 1 === 0 ? formatCount(value, locale) : new Intl.NumberFormat(locale === 'ar' ? 'ar-OM-u-nu-arab' : 'en-OM', { minimumFractionDigits: 1 }).format(value);
  const full = Math.floor(value);
  return (
    <span className="rating" role="img" aria-label={label.replace('{rating}', shown)}>
      <span aria-hidden="true">
        {'★'.repeat(full)}
        {value % 1 ? '⯪' : ''}
        {'☆'.repeat(5 - full - (value % 1 ? 1 : 0))}
      </span>
    </span>
  );
}
