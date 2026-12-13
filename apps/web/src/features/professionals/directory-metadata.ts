import type { Metadata } from 'next';
import { LOCALES, type Locale } from '../../lib/locale';
import { publicMetadata } from '../../lib/seo';
import { directoryHref, type ParsedDirectoryQuery } from './directory';

type Env = Record<string, string | undefined>;

/**
 * Metadata of a list page with filters (a directory tab, a maintenance category, the brokers): the clean page is
 * indexed under its own URL; any other combination (filters, a later page, a value that was dropped) is
 * `noindex, follow` and names the clean page as its canonical URL. Outside production every page stays noindex
 * (publicMetadata).
 */
export function listMetadata({
  locale,
  path,
  href,
  clean,
  title,
  description,
  siteName,
  env = process.env,
}: {
  locale: Locale;
  /** The page path after the locale, without a query. */
  path: string;
  /** The clean page in a language (its canonical URL, with the query that makes it that page). */
  href: (language: Locale) => string;
  clean: boolean;
  title: string;
  description: string;
  siteName: string;
  env?: Env;
}): Metadata {
  const meta = publicMetadata({ locale, path, title, description, siteName, env });
  return {
    ...meta,
    alternates: { canonical: href(locale), languages: { ...Object.fromEntries(LOCALES.map((language) => [language, href(language)])), 'x-default': href('en') } },
    openGraph: { ...meta.openGraph, url: href(locale) },
    ...(env.APP_ENV === 'production' && !clean ? { robots: { index: false, follow: true } } : {}),
  };
}

/** Metadata of a Development & Building directory page: a type tab page is the clean page. */
export function directoryMetadata({
  locale,
  parsed,
  title,
  description,
  siteName,
  env = process.env,
}: {
  locale: Locale;
  parsed: ParsedDirectoryQuery;
  title: string;
  description: string;
  siteName: string;
  env?: Env;
}): Metadata {
  return listMetadata({ locale, path: '/professionals', href: (language) => directoryHref(language, { type: parsed.query.type }), clean: parsed.clean, title, description, siteName, env });
}
