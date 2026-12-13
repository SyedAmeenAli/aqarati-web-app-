import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { normaliseDigits, normaliseOmanPhone } from '../../src/features/onboarding/rules';

const ar = JSON.parse(readFileSync(new URL('../../messages/ar.json', import.meta.url), 'utf8')) as {
  onboarding: { form: { phoneHint: string }; otp: { sentWhatsApp: string; sentSms: string } };
};

describe('Arabic texts show Arabic-Indic digits', () => {
  it('the 6-digit code sentences', () => {
    for (const text of [ar.onboarding.otp.sentWhatsApp, ar.onboarding.otp.sentSms]) {
      expect(text).not.toMatch(/[0-9]/);
      expect(text).toContain('رمزًا من ٦ أرقام');
    }
  });

  it('the phone hint, with the same synthetic example kept left to right', () => {
    const hint = ar.onboarding.form.phoneHint;
    expect(hint).not.toMatch(/[0-9]/);
    expect(hint).toContain('٨ أرقام');
    // Isolated left to right, with a left-to-right mark before the space: without it the bidi rules still turn
    // the space between two Arabic-Indic numbers right to left and show 4567 first.
    expect(hint).toContain('\u2066٩١٢٣\u200e ٤٥٦٧\u2069');
    expect(normaliseDigits(hint).replace(/[\u200e\u2066-\u2069]/g, '')).toContain('9123 4567');
  });

  it('the number field still takes both digit sets', () => {
    expect(normaliseOmanPhone('٩١٢٣ ٤٥٦٧')).toBe('+96891234567');
    expect(normaliseOmanPhone('9123 4567')).toBe('+96891234567');
  });
});
