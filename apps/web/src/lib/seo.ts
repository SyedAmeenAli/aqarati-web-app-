import type { Metadata } from 'next';
import { LOCALES, type Locale } from './locale';

// Search-engine metadata of the public pages (architecture 124.2, 124.3): canonical URL, hreflang alternates for
// en, ar and x-default (English), Open Graph defaults. Outside production every page is noindex (proxy.ts also
// sends X-Robots-Tag); the auth, account and workspace groups are noindex everywhere (PRIVATE_ROBOTS).

type Env = Record<string, string | undefined>;

export const PRIVATE_ROBOTS = { index: false, follow: false } as const;

const ORIGIN = /^https:\/\/[a-z0-9.-]+(:[0-9]+)?$/;
const OG_LOCALE: Record<Locale, string> = { en: 'en_OM', ar: 'ar_OM' };

/**
 * WEB_PUBLIC_ORIGIN (for example https://www.<client-domain>), the base of absolute URLs, or null: links then stay
 * root-relative. Never taken from the request's Host header, which a visitor controls and the CDN would cache.
 */
export function siteOrigin(env: Env = process.env): URL | null {
  const value = env.WEB_PUBLIC_ORIGIN;
  if (!value) return null;
  if (!ORIGIN.test(value)) {
    // Read on every page and every listing redirect: reported once per process.
    if (!originWarned) {
      originWarned = true;
      console.warn('web config: WEB_PUBLIC_ORIGIN is not an https origin; links stay relative');
    }
    return null;
  }
  return new URL(value);
}

let originWarned = false;

export interface PublicPage {
  locale: Locale;
  /** Path after the locale, '' for the landing page; never a query string. */
  path: string;
  title: string;
  description: string;
  /** The site name in the page language. Defaults to the title. */
  siteName?: string;
  /** An https image for link previews (Open Graph and a large Twitter card), for example a listing's cover. */
  image?: string;
  env?: Env;
}

export function publicMetadata({ locale, path, title, description, siteName, image, env = process.env }: PublicPage): Metadata {
  if (path !== '' && !/^\/[A-Za-z0-9/_-]*$/.test(path)) throw new Error('publicMetadata: the path must be a plain path');
  const url = (language: Locale) => `/${language}${path}`;
  const base = siteOrigin(env);
  return {
    title,
    description,
    ...(base ? { metadataBase: base } : {}),
    alternates: {
      canonical: url(locale),
      languages: { ...Object.fromEntries(LOCALES.map((language) => [language, url(language)])), 'x-default': url('en') },
    },
    openGraph: {
      type: 'website',
      siteName: siteName ?? title,
      title,
      description,
      url: url(locale),
      locale: OG_LOCALE[locale],
      alternateLocale: LOCALES.filter((language) => language !== locale).map((language) => OG_LOCALE[language]),
      ...(image ? { images: [{ url: image }] } : {}),
    },
    twitter: image ? { card: 'summary_large_image', title, description, images: [image] } : { card: 'summary', title, description },
    ...(env.APP_ENV === 'production' ? {} : { robots: PRIVATE_ROBOTS }),
  };
}
