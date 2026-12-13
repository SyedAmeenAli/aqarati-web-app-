import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AboutPageBody } from '../../../../src/features/about/AboutPageBody';
import { aboutMetadata } from '../../../../src/features/about/metadata';
import { isLocale, LOCALES } from '../../../../src/lib/locale';

type Props = { params: Promise<{ locale: string }> };

// The two locales. The page still renders per request: the [locale] layout is dynamic (a CSP nonce per request).
export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? aboutMetadata(locale, '') : {};
}

/** The About home: the old About site's landing page, same words, no API call. */
export default async function AboutHomePage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <AboutPageBody locale={locale} page="" />;
}
