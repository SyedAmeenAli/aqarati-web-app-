'use client';

import { useEffect, useRef, useState } from 'react';
import { call, createApiClient } from '../../api/client';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import {
  BUILT_IN_LOAN_TERMS,
  calculateLoan,
  formatLoanMoney,
  loanFieldValue,
  loanPriceInput,
  loanTermsFrom,
  parseAmount,
  parseLoanPrice,
  type LoanTerms,
} from './calculator';

type Field = 'price' | 'downPct' | 'rate' | 'term';
type Values = Record<Field, string>;

const FIELDS: readonly Field[] = ['price', 'downPct', 'rate', 'term'];

const termValues = (terms: LoanTerms): Omit<Values, 'price'> => ({
  downPct: loanFieldValue(terms.downPaymentPct),
  rate: loanFieldValue(terms.ratePct),
  term: String(terms.termYears),
});

/**
 * The Loan Calculator (the mobile "Loan payment" calculator): the built-in terms on the server and at first paint,
 * then ?price= of a listing and loan_defaults of GET /app/config?platform=web, which replace only the fields the
 * visitor has not changed. Nothing is sent or stored. A failed config call keeps the built-in terms.
 */
export function LoanCalculator({
  locale,
  texts: t,
  apiBaseUrl,
  buildId,
}: {
  locale: Locale;
  texts: Messages['loan'];
  apiBaseUrl: string | null;
  buildId: string;
}) {
  const [values, setValues] = useState<Values>({ price: '', ...termValues(BUILT_IN_LOAN_TERMS) });
  const edited = useRef(new Set<Field>());

  useEffect(() => {
    const price = loanPriceInput(new URLSearchParams(window.location.search).get('price'));
    if (price) setValues((current) => (edited.current.has('price') ? current : { ...current, price }));
    if (!apiBaseUrl) return;
    let live = true;
    const api = createApiClient({ baseUrl: apiBaseUrl, locale, buildId, retryDelaysMs: [] });
    call(api.GET('/app/config', { params: { query: { platform: 'web' } } })).then(
      (config) => {
        if (!live || !config.loan_defaults) return;
        const terms = termValues(loanTermsFrom(config.loan_defaults));
        setValues((current) => {
          const next = { ...current };
          for (const field of ['downPct', 'rate', 'term'] as const) if (!edited.current.has(field)) next[field] = terms[field];
          return next;
        });
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [apiBaseUrl, buildId, locale]);

  const parsed = { price: parseLoanPrice(values.price), downPct: parseAmount(values.downPct), rate: parseAmount(values.rate), term: parseAmount(values.term) };
  const result = calculateLoan(parsed);
  const labels: Record<Field, string> = { price: t.price, downPct: t.down, rate: t.rate, term: t.term };
  const units: Record<Field, string> = { price: t.unitOmr, downPct: t.unitPercent, rate: t.unitPercent, term: t.unitYears };

  return (
    <div className="loan">
      <form className="loan__fields" onSubmit={(event) => event.preventDefault()}>
        {FIELDS.map((field) => {
          const id = `loan-${field}`;
          const invalid = values[field].trim() !== '' && parsed[field] === null;
          return (
            <div className="field" key={field}>
              <label htmlFor={id}>{labels[field]}</label>
              <span className="loan__input">
                <input
                  id={id}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  dir="ltr"
                  value={values[field]}
                  aria-invalid={invalid || undefined}
                  aria-describedby={`${id}-unit${invalid ? ` ${id}-error` : ''}`}
                  onChange={(event) => {
                    edited.current.add(field);
                    const value = event.target.value;
                    setValues((current) => ({ ...current, [field]: value }));
                  }}
                />
                <span className="loan__unit" id={`${id}-unit`}>
                  {units[field]}
                </span>
              </span>
              {invalid ? (
                <span className="field__error" id={`${id}-error`}>
                  {t.notNumber}
                </span>
              ) : null}
            </div>
          );
        })}
      </form>
      <div className="loan__result" aria-live="polite">
        {result ? (
          <>
            <p className="loan__hero">
              <span className="loan__hero-label">{t.monthly}</span>
              <span className="loan__hero-value" data-testid="loan-monthly">
                {formatLoanMoney(result.monthly, locale)}
              </span>
            </p>
            <div className="loan__split" role="img" aria-label={`${t.loan}: ${formatLoanMoney(result.loan, locale)}. ${t.interest}: ${formatLoanMoney(result.interest, locale)}`}>
              <span className="loan__split-loan" data-share={Math.round((result.loan / (result.loan + result.interest)) * 20) * 5} />
              <span className="loan__split-interest" />
            </div>
            <dl className="loan__lines">
              {(
                [
                  [t.downAmount, result.down],
                  [t.loan, result.loan],
                  [t.interest, result.interest],
                  [t.totalPaid, result.totalPaid],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{formatLoanMoney(value, locale)}</dd>
                </div>
              ))}
            </dl>
            <p className="loan__note">{t.note}</p>
          </>
        ) : (
          <p className="loan__note">{t.hint}</p>
        )}
      </div>
      <p className="loan__indicative">{t.indicative}</p>
      <p className="loan__disclaimer">{t.disclaimer}</p>
    </div>
  );
}
