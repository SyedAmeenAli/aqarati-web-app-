import { isLocale, type Locale } from '../../lib/locale';
import type { components } from '../../api/generated/openapi';

// The URL rules of the detail pages (architecture 124.1): /<locale>/<section>/<id>/<slug> for a firm (professionals),
// a project (projects), an Aqarati Broker (brokers) and a maintenance provider (maintenance/providers), where the id
// is authoritative and the slug cosmetic. A wrong or missing slug
// answers 301 to the canonical URL; anything that is not public answers 404. Pure functions: proxy.ts and the pages
// share them.

export type ProfessionalType = components['schemas']['ProfessionalType'];
export type ServiceType = components['schemas']['ServiceType'];
export type DetailSection = 'professionals' | 'projects' | 'brokers' | 'maintenance/providers';

/** The firm and project pages. */
export const DIRECTORY_SECTIONS: readonly DetailSection[] = ['professionals', 'projects'];
/** Every detail page with a slug gate in proxy.ts. */
export const DETAIL_SECTIONS: readonly DetailSection[] = ['professionals', 'projects', 'brokers', 'maintenance/providers'];

export const PROFESSIONAL_TYPES: readonly ProfessionalType[] = ['construction', 'development', 'architecture', 'interior_exterior'];
export const SERVICE_TYPES: readonly ServiceType[] = ['interior', 'exterior', 'both'];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** The contract's Slug pattern (lower-case ASCII words joined by single dashes, at most 80 characters). */
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** An organisation or project id as the API writes it: a lower-case UUID. Anything else is never a page (404, no API call). */
export function isDirectoryId(value: string): boolean {
  return UUID.test(value);
}

export interface DetailRoute {
  locale: Locale;
  section: DetailSection;
  id: string;
  /** The path segments after the id (the slug, normally one). */
  slug: string[];
}

/**
 * The parts of a detail URL of one of the sections (the firm and project pages unless told otherwise), or null for
 * any other path. The id is not checked here (isDirectoryId).
 */
export function detailRoute(pathname: string, sections: readonly DetailSection[] = DIRECTORY_SECTIONS): DetailRoute | null {
  const [, locale, ...rest] = pathname.split('/');
  if (!isLocale(locale)) return null;
  for (const section of sections) {
    const parts = section.split('/');
    if (!parts.every((part, index) => rest[index] === part)) continue;
    const [id, ...slug] = rest.slice(parts.length);
    return id ? { locale, section, id, slug: slug.filter((part) => part !== '') } : null;
  }
  return null;
}

/** The canonical path; the id alone when the API gives no slug in the contract's pattern. */
export function canonicalDetailPath(section: DetailSection, locale: Locale, id: string, slug: string | undefined): string {
  return slug && slug.length <= 80 && SLUG.test(slug) ? `/${locale}/${section}/${id}/${slug}` : `/${locale}/${section}/${id}`;
}

/** Where a URL must be sent (301), or null when it already is the canonical URL. */
export function detailSlugRedirect(route: DetailRoute, apiSlug: string | undefined): string | null {
  const canonical = canonicalDetailPath(route.section, route.locale, route.id, apiSlug);
  const requested = `/${route.locale}/${route.section}/${[route.id, ...route.slug].join('/')}`;
  return requested === canonical ? null : canonical;
}

/**
 * The link to the next page of a profile's project or review list when the browser cannot read the API: a plain
 * link with the cursor of that list, keeping the cursor of the other one.
 */
export function profileCursorHref(path: string, current: { projects?: string; reviews?: string }, list: 'projects' | 'reviews', next: string): string {
  const values = { ...current, [list]: next };
  const params = new URLSearchParams();
  if (values.projects) params.set('projects_cursor', values.projects);
  if (values.reviews) params.set('reviews_cursor', values.reviews);
  return `${path}?${params}`;
}
