import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ABOUT_PAGES, type AboutPage } from '../../../../../src/features/about/about-redirects';
import { AboutPageBody } from '../../../../../src/features/about/AboutPageBody';
import { aboutMetadata } from '../../../../../src/features/about/metadata';
import { isLocale, LOCALES } from '../../../../../src/lib/locale';

type Props = { params: Promise<{ locale: string; page: string }> };

// The About pages listed in ABOUT_PAGES only: any other name is a 404. generateStaticParams below only lists the
// valid names; the [locale] layout is dynamic (a CSP nonce per request), so each page renders per request and the
// CDN keeps it for a day, like the legal pages (src/lib/cache.ts, static group).
export const dynamicParams = false;

const PAGES = ABOUT_PAGES.filter((page) => page !== '');

function aboutPage(name: string): AboutPage | null {
  return PAGES.find((page) => page === `/${name}`) ?? null;
}

export function generateStaticParams() {
  return LOCALES.flatMap((locale) => PAGES.map((page) => ({ locale, page: page.slice(1) })));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, page: name } = await params;
  const page = aboutPage(name);
  return isLocale(locale) && page ? aboutMetadata(locale, page) : {};
}

export default async function AboutSubPage({ params }: Props) {
  const { locale, page: name } = await params;
  const page = aboutPage(name);
  if (!isLocale(locale) || !page) notFound();
  return <AboutPageBody locale={locale} page={page} />;
}
