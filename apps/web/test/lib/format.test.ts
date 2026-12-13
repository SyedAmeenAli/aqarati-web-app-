import { describe, expect, it } from 'vitest';
import { formatCount, formatPrice } from '../../src/lib/format';

const ARABIC_INDIC = /[٠-٩]/;
const LATIN_DIGIT = /[0-9]/;

describe('formatPrice', () => {
  it('shows whole OMR without decimals, baisa with three, and Latin digits in English', () => {
    expect(formatPrice('185000.000', 'en')).toBe('OMR 185,000');
    expect(formatPrice('62000', 'en')).toBe('OMR 62,000');
    expect(formatPrice('1200.500', 'en')).toBe('OMR 1,200.500');
    expect(formatPrice('0.5', 'en')).toBe('OMR 0.500');
  });

  it('shows Arabic-Indic digits and the Arabic currency sign in Arabic', () => {
    const price = formatPrice('185000.000', 'ar');
    expect(price).toMatch(ARABIC_INDIC);
    expect(price).not.toMatch(LATIN_DIGIT);
    expect(price).toContain('١٨٥');
    // A whole amount has no decimals; baisa keep three after the Arabic decimal separator.
    expect(price).not.toContain('٫');
    expect(formatPrice('1200.500', 'ar')).toContain('٫٥٠٠');
    expect(price).toContain('ر.ع.');
  });

  it('keeps the exact decimal value of the API string (no floating-point rounding)', () => {
    expect(formatPrice('1234567890123.456', 'en')).toBe('OMR 1,234,567,890,123.456');
  });

  it('shows nothing for a value that is not a decimal amount', () => {
    for (const value of ['', 'abc', '1e5', '12.3.4', '-', 'NaN']) expect(formatPrice(value, 'en')).toBe('');
  });
});

describe('formatCount', () => {
  it('uses the digits of the page language', () => {
    expect(formatCount(1250, 'en')).toBe('1,250');
    expect(formatCount(4, 'ar')).toBe('٤');
    expect(formatCount(1250, 'ar')).not.toMatch(LATIN_DIGIT);
  });
});
