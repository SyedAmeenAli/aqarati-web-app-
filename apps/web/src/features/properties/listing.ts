import type { components } from '../../api/generated/openapi';
import { isLocale, type Locale } from '../../lib/locale';

// The rules of the listing detail URL (architecture 124.1, P5-D6, P5-D7): /<locale>/properties/<id>/<slug>, where
// the id is authoritative and the slug cosmetic. A wrong or missing slug answers 301 to the canonical URL; an
// expired listing (the renderer's 404 with details status=expired) answers 410 with links to similar listings;
// anything else that is not public answers 404. Pure functions: proxy.ts and the page share them.

type PropertyImage = components['schemas']['PropertyImage'];
type ErrorDetail = components['schemas']['ErrorDetail'];
export type PropertyCategory = components['schemas']['PropertyCategory'];
export type ListingType = components['schemas']['ListingType'];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** The contract's Slug pattern (lower-case ASCII words joined by single dashes, at most 80 characters). */
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const CATEGORIES: readonly PropertyCategory[] = ['residential', 'commercial', 'agriculture', 'industrial'];
const LISTING_TYPES: readonly ListingType[] = ['buy', 'rent', 'invest'];

/**
 * A listing id as the API writes it: a lower-case UUID. Anything else, an upper-case UUID too, is never a listing
 * (404, no API call): every link the site and the sitemap make uses the API's lower-case id.
 */
export function isListingId(value: string): boolean {
  return UUID.test(value);
}

export interface ListingRoute {
  locale: Locale;
  id: string;
  /** The path segments after the id (the slug, normally one). */
  slug: string[];
}

/** The parts of a detail URL, or null for any other path. The id is not checked here (isListingId). */
export function listingRoute(pathname: string): ListingRoute | null {
  const [, locale, section, id, ...slug] = pathname.split('/');
  if (!isLocale(locale) || section !== 'properties' || !id) return null;
  return { locale, id, slug: slug.filter((part) => part !== '') };
}

/** The canonical path of a listing; the id alone when the API gives no slug in the contract's pattern. */
export function canonicalListingPath(locale: Locale, id: string, slug: string | undefined): string {
  return slug && slug.length <= 80 && SLUG.test(slug) ? `/${locale}/properties/${id}/${slug}` : `/${locale}/properties/${id}`;
}

/** Where a detail URL must be sent (301), or null when it already is the canonical URL. */
export function slugRedirect(route: ListingRoute, apiSlug: string | undefined): string | null {
  const canonical = canonicalListingPath(route.locale, route.id, apiSlug);
  const requested = route.slug.length > 0 ? `/${route.locale}/properties/${route.id}/${route.slug.join('/')}` : `/${route.locale}/properties/${route.id}`;
  return requested === canonical ? null : canonical;
}

export interface Gone {
  category: PropertyCategory | null;
  listingType: ListingType | null;
}

const oneOf = <T extends string>(values: readonly T[], value: string | undefined): T | null =>
  value !== undefined && (values as readonly string[]).includes(value) ? (value as T) : null;

/** The renderer's 404 details: gone (410) when status=expired; null (a plain 404) otherwise. */
export function goneFromDetails(details: readonly ErrorDetail[] | undefined): Gone | null {
  const code = (field: string) => details?.find((detail) => detail.field === field)?.code;
  if (code('status') !== 'expired') return null;
  return { category: oneOf(CATEGORIES, code('category')), listingType: oneOf(LISTING_TYPES, code('listing_type')) };
}

/** The results page of similar listings (same category and listing type, when known). */
export function similarListingsHref(locale: Locale, gone: Gone): string {
  const query = new URLSearchParams();
  if (gone.category) query.set('category', gone.category);
  if (gone.listingType) query.set('listing_type', gone.listingType);
  return query.size > 0 ? `/${locale}/properties?${query}` : `/${locale}/properties`;
}

/**
 * The request header in which proxy.ts tells the page that the listing is gone (the response is then 410). The
 * proxy always sets it on detail requests, so a visitor's own value never reaches the page.
 */
export const GONE_HEADER = 'x-aqarati-listing-gone';

export function goneHeaderValue(gone: Gone): string {
  return `gone;category=${gone.category ?? ''};listing_type=${gone.listingType ?? ''}`;
}

export function parseGoneHeader(value: string | null | undefined): Gone | null {
  const match = /^gone;category=([a-z_]*);listing_type=([a-z_]*)$/.exec(value ?? '');
  if (!match) return null;
  return { category: oneOf(CATEGORIES, match[1]), listingType: oneOf(LISTING_TYPES, match[2]) };
}

export interface GalleryImage {
  id: string;
  src: string;
  srcSet?: string;
  width: number;
  height: number;
}

const W1280 = /\/w1280\.webp$/;
/** Characters a photo URL never has; a comma or a space would also split a srcset entry. */
const UNSAFE_URL = /[\s,"'<>\\]/;

/**
 * Whether a photo URL from the API may be shown, put in structured data or in a link preview: https, nothing that
 * could break a srcset or an attribute, and on the media host when MEDIA_PUBLIC_ORIGIN is set.
 */
export function isMediaUrl(url: string, mediaOrigin: string | null): boolean {
  if (UNSAFE_URL.test(url)) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return parsed.protocol === 'https:' && (mediaOrigin === null || parsed.origin === mediaOrigin);
}

/**
 * The photos in their order, media host URLs only (isMediaUrl). The API gives each photo's w1280 WebP variant; its
 * w640 sibling (the card variant, always published with it) joins the srcset so phones load the smaller file.
 */
export function galleryImages(images: readonly PropertyImage[], mediaOrigin: string | null = null): GalleryImage[] {
  return [...images]
    .filter((image) => isMediaUrl(image.url, mediaOrigin))
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(({ id, url, width, height }) => ({
      id,
      src: url,
      ...(W1280.test(url) ? { srcSet: `${url.replace(W1280, '/w640.webp')} 640w, ${url} 1280w` } : {}),
      width,
      height,
    }));
}
