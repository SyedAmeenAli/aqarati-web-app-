import type { components } from '../../api/generated/openapi';
import { formatPrice } from '../../lib/format';
import type { Locale } from '../../lib/locale';
import { normaliseDigits } from '../onboarding/digits';

// The Loan Calculator: the same fields, rules and maths as the mobile "Loan payment" calculator
// (apps/mobile/lib/models/calculators.dart). It runs in the browser only: nothing is sent or stored.

type LoanDefaults = components['schemas']['LoanDefaults'];

export interface LoanTerms {
  downPaymentPct: number;
  ratePct: number;
  termYears: number;
}

/** The built-in starting terms: 20 % down, 5.5 % a year, 20 years. */
export const BUILT_IN_LOAN_TERMS: LoanTerms = { downPaymentPct: 20, ratePct: 5.5, termYears: 20 };

/** loan_defaults of GET /app/config when present, else the built-in terms. */
export function loanTermsFrom(defaults: LoanDefaults | null | undefined): LoanTerms {
  if (!defaults) return BUILT_IN_LOAN_TERMS;
  return { downPaymentPct: defaults.down_payment_pct, ratePct: defaults.rate_pct, termYears: defaults.term_years };
}

/** A value as a field's starting text: 20, 5.5, 4.75 (no trailing zeros). */
export function loanFieldValue(value: number): string {
  return value.toFixed(4).replace(/\.?0+$/, '');
}

/** A listing's API price ("125000.000") as typed digits ("125000"); null when it is not a plain positive decimal. */
export function loanPriceInput(price: string | null | undefined): string | null {
  const match = /^(\d{1,12})(?:\.(\d{1,3}))?$/.exec(price?.trim() ?? '');
  if (!match) return null;
  const whole = match[1]!.replace(/^0+(?=\d)/, '');
  const fraction = (match[2] ?? '').replace(/0+$/, '');
  if (whole === '0' && fraction === '') return null;
  return fraction === '' ? whole : `${whole}.${fraction}`;
}

/** A typed number in Latin or Arabic digits (thousands separators ignored, ٫ as the decimal sign); null otherwise. */
export function parseAmount(text: string): number | null {
  const plain = normaliseDigits(text).replace(/[,٬]/g, '').replace(/٫/g, '.').trim();
  if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(plain)) return null;
  return Number(plain);
}

/** The largest price the calculator takes: 12 whole digits, as a listing price (loanPriceInput). */
const MAX_PRICE_EXCLUSIVE = 1e12;

/** A typed price: parseAmount, and no more than 12 whole digits; null otherwise (the field shows its error). */
export function parseLoanPrice(text: string): number | null {
  const value = parseAmount(text);
  return value !== null && Math.abs(value) < MAX_PRICE_EXCLUSIVE ? value : null;
}

export interface LoanInputs {
  price: number | null;
  downPct: number | null;
  rate: number | null;
  term: number | null;
}

export interface LoanResult {
  monthly: number;
  down: number;
  loan: number;
  interest: number;
  totalPaid: number;
}

/** The monthly payment on `loan` over `months` at a monthly `rate` (a fraction). */
export function monthlyPayment(loan: number, rate: number, months: number): number {
  if (months <= 0 || loan <= 0) return 0;
  if (rate === 0) return loan / months;
  const growth = Math.pow(1 + rate, months);
  return (loan * rate * growth) / (growth - 1);
}

/** The results, or null while an input is missing or out of range: nothing is ever computed from a guess. */
export function calculateLoan({ price, downPct, rate, term }: LoanInputs): LoanResult | null {
  if (price === null || price <= 0) return null;
  if (downPct === null || downPct < 0 || downPct > 100) return null;
  if (rate === null || rate < 0 || rate > 60) return null;
  if (term === null || term <= 0 || term > 50) return null;
  const down = (price * downPct) / 100;
  const loan = price - down;
  const months = Math.round(term * 12);
  const monthly = monthlyPayment(loan, rate / 100 / 12, months);
  return { monthly, down, loan, interest: monthly * months - loan, totalPaid: monthly * months + down };
}

/** An amount as an API-style decimal with exactly three places, rounded once, to the fils. */
export function omrThreeDecimals(value: number): string {
  const fils = Math.round(value * 1000);
  const sign = fils < 0 ? '-' : '';
  const abs = Math.abs(fils);
  return `${sign}${Math.floor(abs / 1000)}.${String(abs % 1000).padStart(3, '0')}`;
}

/** An amount as the page shows it: OMR with three decimals, in the digits of the page language. */
export function formatLoanMoney(value: number, locale: Locale): string {
  return formatPrice(omrThreeDecimals(value), locale, true);
}
