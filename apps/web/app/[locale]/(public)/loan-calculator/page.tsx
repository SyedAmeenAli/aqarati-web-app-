import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DirectoryBanner } from '../../../../src/components/public/DirectoryBanner';
import { LoanCalculator } from '../../../../src/features/loan/LoanCalculator';
import { isLocale } from '../../../../src/lib/locale';
import { messages } from '../../../../src/lib/messages';
import { publicConfig } from '../../../../src/lib/public-config';
import { publicMetadata } from '../../../../src/lib/seo';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { loan, header } = messages(locale);
  return publicMetadata({ locale, path: '/loan-calculator', title: loan.title, description: loan.description, siteName: header.brand });
}

/**
 * Loan Calculator: the same HTML for every visitor and every ?price= (the CDN keeps it for a day, src/lib/cache.ts);
 * the maths, the price of a listing and the config's defaults are applied in the browser. No JSON-LD.
 */
export default async function LoanCalculatorPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = messages(locale).loan;
  const config = publicConfig();
  return (
    <main id="main" className="page page--narrow">
      <DirectoryBanner title={t.title} lead={t.line} photo="interior" />
      <LoanCalculator locale={locale} texts={t} apiBaseUrl={config.apiBaseUrl} buildId={config.buildId} />
    </main>
  );
}
