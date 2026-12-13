import 'server-only';
import type { RendererClient } from '../../api/server';
import type { components } from '../../api/generated/openapi';
import { LOCALES, type Locale } from '../../lib/locale';

// The sitemaps (architecture 124.3): /sitemap.xml is an index of /sitemaps/<type>-<locale>.xml (one per public page
// type and language, split into -2, -3 above 50,000 URLs) and /sitemaps/static-<locale>.xml. The entries come from
// the renderer's GET /public/sitemap, which lists only what anyone may read (approved, visible, active, not
// expired); the web adds nothing and keeps nothing else. URLs are absolute on WEB_PUBLIC_ORIGIN, never on the
// request's Host header.

export const SITEMAP_TYPES = ['property', 'professional', 'project', 'provider', 'broker'] as const;
export type SitemapType = (typeof SITEMAP_TYPES)[number];
export type SitemapEntry = components['schemas']['SitemapEntry'];

/** The page path of each type, after the locale (the P5 route map). */
const TYPE_PATH: Record<SitemapType, string> = {
  property: '/properties',
  professional: '/professionals',
  project: '/projects',
  provider: '/maintenance/providers',
  broker: '/brokers',
};

/** Pages that are not API items: the landing, the directories, the Loan Calculator and the legal pages. The About
 * pages (/about-us, T331) are added from ABOUT_PAGES in sitemap-routes.ts. */
export const STATIC_PATHS = ['', '/properties', '/development', '/professionals', '/maintenance', '/brokers', '/loan-calculator', '/legal/terms', '/legal/privacy'] as const;
/** A maintenance category page, after the locale. */
export const categoryPath = (key: string) => `/maintenance/${key}`;

/** The sitemaps protocol's limit per file. */
export const MAX_URLS_PER_FILE = 50_000;
/** Entries per renderer call (the API's maximum). */
export const FEED_PAGE_SIZE = 100;
/**
 * A crawl stops here (60,000 entries per type) instead of looping on a broken cursor or filling the memory. It is
 * what the deadline below can reach within the renderer's 600 calls a minute; more needs a cheaper feed (API side).
 */
export const MAX_FEED_PAGES = 600;
/** A crawl that takes longer than this fails (the CDN keeps the last good file meanwhile). */
export const CRAWL_DEADLINE_SECONDS = 60;
/** After a failed crawl, misses answer 503 at once for this long instead of crawling an API that is down again. */
export const FAILURE_KEEP_SECONDS = 30;
/** Ids, slugs and category keys: a plain path segment, so a value from the API cannot reach another path. */
const SEGMENT = /^[A-Za-z0-9_-]{1,128}$/;

/** The answer while a failure is remembered: the route answers 503 without logging it again. */
export class RememberedFailure extends Error {
  constructor() {
    super('sitemap feed failed recently');
    this.name = 'RememberedFailure';
  }
}

export type SitemapFile = { kind: 'type'; type: SitemapType; locale: Locale; part: number } | { kind: 'static'; locale: Locale };

const FILE = /^(property|professional|project|provider|broker|static)-(en|ar)(?:-([2-9]|[1-9][0-9]{1,3}))?\.xml$/;

/** A file name under /sitemaps/, or null. Part 1 has no number; static files have no parts. */
export function parseSitemapFile(name: string): SitemapFile | null {
  const match = FILE.exec(name);
  if (!match) return null;
  const [, type, locale, part] = match as unknown as [string, SitemapType | 'static', Locale, string | undefined];
  if (type === 'static') return part === undefined ? { kind: 'static', locale } : null;
  return { kind: 'type', type, locale, part: part === undefined ? 1 : Number(part) };
}

export function sitemapFileName(file: SitemapFile): string {
  if (file.kind === 'static') return `static-${file.locale}.xml`;
  return `${file.type}-${file.locale}${file.part === 1 ? '' : `-${file.part}`}.xml`;
}

/** Files needed for `count` URLs (always at least one, so an empty type still has its file). */
export function partsOf(count: number): number {
  return Math.max(1, Math.ceil(count / MAX_URLS_PER_FILE));
}

/** The entries of one part (1-based), or null for a part past the end. */
export function slicePart<T>(entries: readonly T[], part: number): T[] | null {
  if (part < 1 || part > partsOf(entries.length)) return null;
  return entries.slice((part - 1) * MAX_URLS_PER_FILE, part * MAX_URLS_PER_FILE);
}

/** The page path (after the locale) of a feed entry, or null when its id or slug is not a plain segment. */
export function entryPath(type: SitemapType, entry: Pick<SitemapEntry, 'id' | 'slug'>): string | null {
  if (!SEGMENT.test(entry.id) || !SEGMENT.test(entry.slug)) return null;
  return `${TYPE_PATH[type]}/${entry.id}/${entry.slug}`;
}

export interface SitemapUrl {
  /** Path after the locale, '' for the landing page. */
  path: string;
  lastmod?: string;
}

const XML_HEAD = '<?xml version="1.0" encoding="UTF-8"?>\n';

function escapeXml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&${{ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot', "'": 'apos' }[c]};`);
}

/** A urlset in one language, each URL with its en, ar and x-default (English) alternates. */
export function urlsetXml(origin: string, locale: Locale, urls: readonly SitemapUrl[]): string {
  const href = (language: Locale, path: string) => escapeXml(`${origin}/${language}${path}`);
  const lines = urls.map(({ path, lastmod }) => {
    const alternates = [...LOCALES.map((language) => [language, language] as const), ['x-default', 'en'] as const]
      .map(([hreflang, language]) => `<xhtml:link rel="alternate" hreflang="${hreflang}" href="${href(language, path)}"/>`)
      .join('');
    return `<url><loc>${href(locale, path)}</loc>${lastmod ? `<lastmod>${escapeXml(lastmod)}</lastmod>` : ''}${alternates}</url>\n`;
  });
  return `${XML_HEAD}<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${lines.join('')}</urlset>\n`;
}

/** The sitemap index of the given file names. */
export function sitemapIndexXml(origin: string, files: readonly string[]): string {
  const lines = files.map((file) => `<sitemap><loc>${escapeXml(`${origin}/sitemaps/${file}`)}</loc></sitemap>\n`);
  return `${XML_HEAD}<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${lines.join('')}</sitemapindex>\n`;
}

export interface SitemapFeed {
  /** Every public entry of a type, or null when the renderer is not configured. Throws when the API fails. */
  entries(type: SitemapType): Promise<SitemapEntry[] | null>;
  /** The maintenance category keys, or null when the renderer is not configured. */
  categories(): Promise<string[] | null>;
  /** Drops the kept copy of these types (every type and the categories without an argument). */
  forget(types?: readonly (SitemapType | 'static')[]): void;
}

type Kept<T> = { at: number; value: T };

function isEntry(value: unknown): value is SitemapEntry {
  const entry = value as Partial<SitemapEntry> | null;
  return typeof entry?.id === 'string' && typeof entry.slug === 'string' && typeof entry.updated_at === 'string';
}

/**
 * The renderer's sitemap feed, kept per type for keepSeconds so a burst of CDN misses makes one crawl (parallel
 * callers share it). A failure is passed on (503, never cached by the CDN) and remembered for FAILURE_KEEP_SECONDS
 * so misses do not crawl a failing API again. forget() is called by the revalidation endpoint and clears both.
 */
export function createSitemapFeed({
  client,
  keepSeconds,
  now = Date.now,
}: {
  client: () => RendererClient | null;
  keepSeconds: () => number;
  now?: () => number;
}): SitemapFeed {
  const kept = new Map<SitemapType | 'static', Kept<unknown>>();
  const failed = new Map<SitemapType | 'static', Kept<unknown>>();
  const pending = new Map<SitemapType | 'static', Promise<unknown>>();
  // A crawl that started before a forget() must not put its (older) answer back.
  let generation = 0;

  function cached<T>(key: SitemapType | 'static', load: (renderer: RendererClient) => Promise<T>): Promise<T | null> {
    const renderer = client();
    if (!renderer) return Promise.resolve(null);
    const entry = kept.get(key);
    if (entry && now() - entry.at < keepSeconds() * 1000) return Promise.resolve(entry.value as T);
    const failure = failed.get(key);
    if (failure && now() - failure.at < FAILURE_KEEP_SECONDS * 1000) return Promise.reject(new RememberedFailure());
    const running = pending.get(key);
    if (running) return running as Promise<T>;
    const started = generation;
    const promise = load(renderer)
      .then(
        (value) => {
          if (started === generation) {
            kept.set(key, { at: now(), value });
            failed.delete(key);
          }
          return value;
        },
        (error: unknown) => {
          if (started === generation) failed.set(key, { at: now(), value: error });
          throw error;
        },
      )
      .finally(() => {
        if (pending.get(key) === promise) pending.delete(key);
      });
    pending.set(key, promise);
    return promise;
  }

  async function crawl(renderer: RendererClient, type: SitemapType): Promise<SitemapEntry[]> {
    const entries: SitemapEntry[] = [];
    const seen = new Set<string>();
    let cursor: string | undefined;
    const deadline = now() + CRAWL_DEADLINE_SECONDS * 1000;
    for (let page = 0; page < MAX_FEED_PAGES; page++) {
      if (now() >= deadline) throw new Error('sitemap feed passed its deadline');
      const query = cursor === undefined ? { type, limit: FEED_PAGE_SIZE } : { type, limit: FEED_PAGE_SIZE, cursor };
      const result = await renderer.lookup('/public/sitemap', { locale: 'en', query });
      if (!result.found) throw new Error('sitemap feed answered 404');
      const { items, next_cursor: next } = result.body as { items?: unknown; next_cursor?: unknown };
      if (!Array.isArray(items) || !items.every(isEntry) || (next !== null && typeof next !== 'string')) {
        throw new Error('sitemap feed sent a malformed page');
      }
      entries.push(...items);
      if (next === null) return entries;
      if (seen.has(next)) throw new Error('sitemap feed repeated a cursor');
      seen.add(next);
      cursor = next;
    }
    throw new Error('sitemap feed did not end');
  }

  return {
    entries: (type) => cached(type, (renderer) => crawl(renderer, type)),
    categories: () =>
      cached('static', async (renderer) => {
        const result = await renderer.lookup('/maintenance/categories', { locale: 'en' });
        if (!result.found || !Array.isArray(result.body)) throw new Error('maintenance categories unavailable');
        return (result.body as { key?: unknown }[]).map((category) => category.key).filter((key): key is string => typeof key === 'string' && SEGMENT.test(key));
      }),
    forget(types) {
      generation++;
      if (!types) {
        kept.clear();
        failed.clear();
        pending.clear();
        return;
      }
      for (const type of types) {
        kept.delete(type);
        failed.delete(type);
        pending.delete(type);
      }
    },
  };
}
