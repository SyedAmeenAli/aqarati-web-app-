'use client';

import { useId } from 'react';
import type { Locale } from '../../lib/locale';
import { STARS, starsLabel } from './model';

/**
 * Stars 1 to 5 as native radios in a radio group: each named "{n} of 5 stars" in the page language, in the order 1 to
 * 5, so the first star sits at the start of the line (the right in Arabic) and the arrow keys follow the page
 * direction. The star glyphs are decoration.
 */
export function StarsInput({
  value,
  onChange,
  locale,
  label,
  starsOf,
  disabled,
  invalid,
  describedBy,
}: {
  value: number | null;
  onChange: (value: number) => void;
  locale: Locale;
  label: string;
  starsOf: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
}) {
  const id = useId();
  return (
    <div className="stars-input" role="radiogroup" aria-labelledby={`${id}-label`} aria-invalid={invalid || undefined} aria-describedby={describedBy}>
      <span id={`${id}-label`} className="stars-input__label">
        {label}
      </span>
      <span className="stars-input__stars">
        {STARS.map((star) => (
          <label key={star} className={`stars-input__star${value !== null && star <= value ? ' stars-input__star--on' : ''}`}>
            <input
              type="radio"
              className="stars-input__radio"
              name={`${id}-stars`}
              value={star}
              checked={value === star}
              disabled={disabled}
              aria-label={starsLabel(star, locale, starsOf)}
              onChange={() => onChange(star)}
            />
            <span aria-hidden="true">{value !== null && star <= value ? '★' : '☆'}</span>
          </label>
        ))}
      </span>
    </div>
  );
}
