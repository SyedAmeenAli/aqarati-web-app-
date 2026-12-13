import { describe, expect, it } from 'vitest';
import {
  BUILT_IN_LOAN_TERMS,
  calculateLoan,
  formatLoanMoney,
  loanFieldValue,
  loanPriceInput,
  loanTermsFrom,
  omrThreeDecimals,
  parseAmount,
  parseLoanPrice,
} from '../../src/features/loan/calculator';

// The vectors are the mobile app's (apps/mobile/test/models/calculators_test.dart and
// test/screens/loan/loan_prefill_test.dart): the same inputs give the same outputs.

describe('loan maths (mobile vectors)', () => {
  it('100,000 OMR, 20 % down, 5.5 % over 25 years', () => {
    const out = calculateLoan({ price: 100_000, downPct: 20, rate: 5.5, term: 25 })!;
    expect(out.monthly).toBeCloseTo(491.27, 2);
    expect(out.down).toBe(20_000);
    expect(out.loan).toBe(80_000);
    expect(Math.abs(out.interest - 67_381)).toBeLessThan(1);
    expect(Math.abs(out.totalPaid - 167_381)).toBeLessThan(1);
  });

  it('at 0 %: the loan divided by the months', () => {
    expect(calculateLoan({ price: 120_000, downPct: 0, rate: 0, term: 10 })!.monthly).toBeCloseTo(1000, 3);
  });

  it('a listing of 125,000 OMR at the built-in terms', () => {
    const out = calculateLoan({ price: 125_000, downPct: 20, rate: 5.5, term: 20 })!;
    expect(out.loan).toBe(100_000);
    expect(out.monthly).toBeCloseTo(687.887, 3);
  });

  it('nothing is computed from missing or out-of-range inputs', () => {
    expect(calculateLoan({ price: null, downPct: 20, rate: 5.5, term: 25 })).toBeNull();
    expect(calculateLoan({ price: 0, downPct: 20, rate: 5.5, term: 25 })).toBeNull();
    expect(calculateLoan({ price: 100_000, downPct: 120, rate: 5.5, term: 25 })).toBeNull();
    expect(calculateLoan({ price: 100_000, downPct: -1, rate: 5.5, term: 25 })).toBeNull();
    expect(calculateLoan({ price: 100_000, downPct: 20, rate: 70, term: 25 })).toBeNull();
    expect(calculateLoan({ price: 100_000, downPct: 20, rate: 5.5, term: 0 })).toBeNull();
    expect(calculateLoan({ price: 100_000, downPct: 20, rate: 5.5, term: 51 })).toBeNull();
    expect(calculateLoan({ price: 100_000, downPct: 20, rate: null, term: 25 })).toBeNull();
  });
});

describe('OMR with three decimals', () => {
  it('rounds once, to the fils', () => {
    expect(omrThreeDecimals(491.26999382517374)).toBe('491.270');
    expect(omrThreeDecimals(687.8873078592345)).toBe('687.887');
    expect(omrThreeDecimals(1000)).toBe('1000.000');
    expect(omrThreeDecimals(0.0005)).toBe('0.001');
  });

  it('the monthly payment as the page shows it, in English and Arabic', () => {
    const monthly = calculateLoan({ price: 125_000, downPct: 20, rate: 5.5, term: 20 })!.monthly;
    expect(formatLoanMoney(monthly, 'en')).toBe('OMR 687.887');
    expect(formatLoanMoney(monthly, 'ar')).toBe('‏٦٨٧٫٨٨٧ ر.ع.‏');
    const mobile = calculateLoan({ price: 100_000, downPct: 20, rate: 5.5, term: 25 })!.monthly;
    expect(formatLoanMoney(mobile, 'en')).toBe('OMR 491.270');
    expect(formatLoanMoney(mobile, 'ar')).toBe('‏٤٩١٫٢٧٠ ر.ع.‏');
  });
});

describe('starting terms', () => {
  it('built in: 20 % down, 5.5 %, 20 years', () => {
    expect(BUILT_IN_LOAN_TERMS).toEqual({ downPaymentPct: 20, ratePct: 5.5, termYears: 20 });
    expect(loanTermsFrom(undefined)).toEqual(BUILT_IN_LOAN_TERMS);
    expect(loanTermsFrom(null)).toEqual(BUILT_IN_LOAN_TERMS);
  });

  it('loan_defaults of the config when it has them', () => {
    expect(loanTermsFrom({ down_payment_pct: 10, rate_pct: 4.75, term_years: 25 })).toEqual({
      downPaymentPct: 10,
      ratePct: 4.75,
      termYears: 25,
    });
  });

  it('as the fields show them: no trailing zeros', () => {
    expect(loanFieldValue(20)).toBe('20');
    expect(loanFieldValue(5.5)).toBe('5.5');
    expect(loanFieldValue(4.75)).toBe('4.75');
    expect(loanFieldValue(0)).toBe('0');
  });
});

describe('?price= from a listing', () => {
  it('a plain positive decimal, as typed digits', () => {
    expect(loanPriceInput('125000.000')).toBe('125000');
    expect(loanPriceInput('99999.500')).toBe('99999.5');
    expect(loanPriceInput('0125000')).toBe('125000');
    expect(loanPriceInput(' 185000.250 ')).toBe('185000.25');
  });

  it('anything else is ignored', () => {
    for (const value of [null, '', 'abc', '0', '0.000', '-5', '1e5', '12.3456', '1,000', '125000abc', '١٢٥٠٠٠']) {
      expect(loanPriceInput(value), String(value)).toBeNull();
    }
  });
});

describe('typed numbers', () => {
  it('Latin, Arabic-Indic and Eastern Arabic-Indic digits', () => {
    expect(parseAmount('125000')).toBe(125_000);
    expect(parseAmount('١٢٥٠٠٠')).toBe(125_000);
    expect(parseAmount('۱۲۵۰۰۰')).toBe(125_000);
    expect(parseAmount('٥٫٥')).toBe(5.5);
    expect(parseAmount('5.5')).toBe(5.5);
  });

  it('thousands separators are ignored', () => {
    expect(parseAmount('125,000')).toBe(125_000);
    expect(parseAmount('١٢٥٬٠٠٠')).toBe(125_000);
  });

  it('empty or not a number', () => {
    for (const value of ['', '   ', 'abc', '1.2.3', '5%', '--1']) {
      expect(parseAmount(value), value).toBeNull();
    }
  });
});

describe('a typed price', () => {
  it('up to 12 whole digits, as a listing price', () => {
    expect(parseLoanPrice('125000')).toBe(125_000);
    expect(parseLoanPrice('999999999999')).toBe(999_999_999_999);
    expect(parseLoanPrice('999999999999.999')).toBe(999_999_999_999.999);
    expect(parseLoanPrice('٩٩٩٩٩٩٩٩٩٩٩٩')).toBe(999_999_999_999);
  });

  it('more than 12 whole digits is not a price: the field shows its error, never blank amounts', () => {
    expect(parseLoanPrice('1000000000000')).toBeNull();
    expect(parseLoanPrice('1234567890123456')).toBeNull();
    expect(parseLoanPrice('١٢٣٤٥٦٧٨٩٠١٢٣')).toBeNull();
    expect(parseLoanPrice('1,000,000,000,000')).toBeNull();
  });

  it('every amount of the largest price is still shown with three decimals', () => {
    const out = calculateLoan({ price: 999_999_999_999, downPct: 0, rate: 60, term: 50 })!;
    for (const value of [out.monthly, out.down, out.loan, out.interest, out.totalPaid]) {
      expect(formatLoanMoney(value, 'en')).toMatch(/^OMR [0-9,]+\.[0-9]{3}$/);
    }
  });

  it('empty or not a number', () => {
    expect(parseLoanPrice('')).toBeNull();
    expect(parseLoanPrice('abc')).toBeNull();
  });
});
