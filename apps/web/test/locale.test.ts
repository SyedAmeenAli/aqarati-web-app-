import { describe, expect, it } from 'vitest';
import { direction, isLocale, preferredLocale } from '../src/lib/locale';

describe('preferredLocale', () => {
  it('uses the saved choice first', () => {
    expect(preferredLocale({ cookie: 'ar', acceptLanguage: 'en-GB,en;q=0.9' })).toBe('ar');
  });

  it('ignores a saved choice that is not a locale', () => {
    expect(preferredLocale({ cookie: 'fr', acceptLanguage: 'ar-OM' })).toBe('ar');
  });

  it('follows Accept-Language by quality', () => {
    expect(preferredLocale({ acceptLanguage: 'fr;q=1, en;q=0.5, ar;q=0.8' })).toBe('ar');
    expect(preferredLocale({ acceptLanguage: 'ar;q=0.2, en-US' })).toBe('en');
  });

  it('skips languages with quality 0 and falls back to English', () => {
    expect(preferredLocale({ acceptLanguage: 'ar;q=0' })).toBe('en');
    expect(preferredLocale({ acceptLanguage: 'de, fr' })).toBe('en');
    expect(preferredLocale({})).toBe('en');
  });
});

describe('locale helpers', () => {
  it('knows the two locales and their direction', () => {
    expect(isLocale('en')).toBe(true);
    expect(isLocale('ar')).toBe(true);
    expect(isLocale('EN')).toBe(false);
    expect(direction('ar')).toBe('rtl');
    expect(direction('en')).toBe('ltr');
  });
});
