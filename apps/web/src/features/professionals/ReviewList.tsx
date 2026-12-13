import type { Ref } from 'react';
import { RatingStars } from '../../components/public/RatingStars';
import { ReportLink } from '../reviews/ReportLink';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import type { PublicReview } from './read';
import { formatDate, withoutContactDetails } from './text';

/** The texts of a review row. */
export type ReviewTexts = Pick<Messages['professionals'], 'reviewDate' | 'edited' | 'report' | 'reportReview'>;

/**
 * Published reviews: stars, the reviewer's display name, the date and the text (as text, with any phone number or
 * email the reviewer wrote hidden). "Report" is a sign-in link (reportHref returns to this page) until a signed-in
 * visitor's ReviewReporting island knows them: then Report opens the dialog, once per review and never on their own.
 */
export function ReviewList({
  items,
  locale,
  texts,
  ratingLabel,
  reportHref,
  listRef,
}: {
  items: readonly PublicReview[];
  locale: Locale;
  texts: ReviewTexts;
  ratingLabel: string;
  reportHref: string;
  listRef?: Ref<HTMLUListElement>;
}) {
  return (
    <ul className="reviews" ref={listRef}>
      {items.map((review) => (
        <li key={review.id} className="review">
          <p className="review__meta">
            <RatingStars rating={review.stars} locale={locale} label={ratingLabel} />
            <strong>{withoutContactDetails(review.reviewer_display_name)}</strong>
            <time dateTime={review.created_at}>{texts.reviewDate.replace('{date}', formatDate(review.created_at, locale))}</time>
            {review.edited ? <span className="review__edited">{texts.edited}</span> : null}
          </p>
          <p className="review__text">{withoutContactDetails(review.comment)}</p>
          <ReportLink
            reviewId={review.id}
            name={withoutContactDetails(review.reviewer_display_name)}
            href={reportHref}
            label={texts.report}
            signInLabel={texts.reportReview.replace('{name}', withoutContactDetails(review.reviewer_display_name))}
          />
        </li>
      ))}
    </ul>
  );
}
