import 'server-only';
import { cache } from 'react';
import { RendererError, rendererClient } from '../../api/server';
import type { components } from '../../api/generated/openapi';
import type { Locale } from '../../lib/locale';
import { apiQuery, type DirectoryQuery } from './directory';
import { isDirectoryId, type ProfessionalType } from './routes';

// What the directory, profile and project pages read, as the renderer (public scope: the API never sends the
// renderer a contact). Missing for a malformed id (no API call), without the renderer setting and for anything that
// is not public (a suspended firm, a project pending review). An API failure is passed on (the error page).

type Schemas = components['schemas'];
export type ProfessionalCard = Schemas['ProfessionalCard'];
export type ProfessionalProfile = Schemas['ProfessionalProfile'];
export type ProjectSummary = Schemas['ProjectSummary'];
export type ProjectDetail = Schemas['ProjectDetail'];
export type PublicReview = Schemas['PublicReview'];
export type LocationTree = Schemas['LocationTree'];
export type PortfolioItem = Schemas['PortfolioItem'];
export type ProfessionalService = Schemas['ProfessionalService'];

/** First-page sizes: the directory, the projects and the reviews of a firm (the pages after them are "load more"). */
export const DIRECTORY_PAGE = 12;
export const PROJECTS_PAGE = 12;
export const REVIEWS_PAGE = 10;

export type Read<T> = { kind: 'found'; body: T } | { kind: 'missing' };

const missing = { kind: 'missing' } as const;

/** A page of a list read with a cursor: `cursor` is the one the page was read with (none when it was refused). */
export type PageRead<T> = { kind: 'found'; body: T; cursor?: string } | { kind: 'missing' };

/**
 * Reads a page with its cursor. A cursor the API refuses with 400 (stale, or edited by hand in the URL) reads the
 * first page instead of showing the error page; any other failure is passed on.
 */
export async function withCursor<T>(cursor: string | undefined, read: (cursor: string | undefined) => Promise<T>): Promise<{ value: T; cursor?: string }> {
  if (!cursor) return { value: await read(undefined) };
  try {
    return { value: await read(cursor), cursor };
  } catch (error) {
    if (error instanceof RendererError && error.status === 400) return { value: await read(undefined) };
    throw error;
  }
}

/** One firm's profile; read once per request (the metadata and the page share it). */
export const readProfessional = cache(async (locale: Locale, id: string): Promise<Read<ProfessionalProfile>> => {
  const client = rendererClient();
  if (!client || !isDirectoryId(id)) return missing;
  const result = await client.lookup('/professionals/{professional_id}', { locale, params: { professional_id: id } });
  return result.found ? { kind: 'found', body: result.body } : missing;
});

/** A firm's approved portfolio (at most 30 items); none without the renderer setting or when it is not public. */
export async function readProfessionalPortfolio(locale: Locale, id: string): Promise<Read<Schemas['PortfolioItemList']>> {
  const client = rendererClient();
  if (!client || !isDirectoryId(id)) return missing;
  const result = await client.lookup('/professionals/{professional_id}/portfolio', { locale, params: { professional_id: id } });
  return result.found ? { kind: 'found', body: result.body } : missing;
}

/** The units of an approved project (at most 500; none for a construction project). */
export async function readProjectUnits(locale: Locale, id: string): Promise<Read<Schemas['UnitList']>> {
  const client = rendererClient();
  if (!client || !isDirectoryId(id)) return missing;
  const result = await client.lookup('/projects/{project_id}/units', { locale, params: { project_id: id } });
  return result.found ? { kind: 'found', body: result.body } : missing;
}

/** The first page of a firm's approved projects. */
export async function readProfessionalProjects(locale: Locale, id: string, cursor?: string): Promise<PageRead<Schemas['ProjectPage']>> {
  const client = rendererClient();
  if (!client || !isDirectoryId(id)) return missing;
  const read = await withCursor(cursor, (value) =>
    client.lookup('/professionals/{professional_id}/projects', { locale, params: { professional_id: id }, query: { limit: PROJECTS_PAGE, ...(value ? { cursor: value } : {}) } }),
  );
  return read.value.found ? { kind: 'found', body: read.value.body, cursor: read.cursor } : missing;
}

/** The first page of a firm's published reviews. */
export async function readProfessionalReviews(locale: Locale, id: string, cursor?: string): Promise<PageRead<Schemas['PublicReviewPage']>> {
  const client = rendererClient();
  if (!client || !isDirectoryId(id)) return missing;
  const read = await withCursor(cursor, (value) =>
    client.lookup('/professionals/{professional_id}/reviews', { locale, params: { professional_id: id }, query: { limit: REVIEWS_PAGE, ...(value ? { cursor: value } : {}) } }),
  );
  return read.value.found ? { kind: 'found', body: read.value.body, cursor: read.cursor } : missing;
}

/** One approved project with its developer; read once per request. */
export const readProject = cache(async (locale: Locale, id: string): Promise<Read<ProjectDetail>> => {
  const client = rendererClient();
  if (!client || !isDirectoryId(id)) return missing;
  const result = await client.lookup('/projects/{project_id}', { locale, params: { project_id: id } });
  return result.found ? { kind: 'found', body: result.body } : missing;
});

/**
 * The directory page of a query with the cursor it was read with (none when the API refused it), or null when the
 * renderer is not configured (the page then shows no firms).
 */
export async function readDirectory(locale: Locale, query: DirectoryQuery): Promise<{ page: Schemas['ProfessionalPage']; cursor?: string } | null> {
  const client = rendererClient();
  if (!client) return null;
  const read = await withCursor(query.cursor, (cursor) => client.get('/professionals', { locale, query: apiQuery({ ...query, cursor }, { limit: DIRECTORY_PAGE }) }));
  return { page: read.value, cursor: read.cursor };
}

const TREE_KEEP_MS = 60_000;
const trees = new Map<Locale, { at: number; tree: LocationTree }>();

/**
 * Oman's governorates, wilayats and areas for the filters, kept in memory for keepMs (a minute by default); null when
 * they cannot be read.
 */
export async function readLocations(locale: Locale, keepMs: number = TREE_KEEP_MS): Promise<LocationTree | null> {
  const client = rendererClient();
  if (!client) return null;
  const kept = trees.get(locale);
  if (kept && Date.now() - kept.at < keepMs) return kept.tree;
  try {
    const tree = await client.get('/reference/locations', { locale });
    trees.set(locale, { at: Date.now(), tree });
    return tree;
  } catch {
    // The filters are an extra: the directory still works without them (the failure is logged by the renderer client).
    return null;
  }
}

const SERVICES_KEEP_MS = 3_600_000;
const serviceLists = new Map<ProfessionalType, { at: number; services: ProfessionalService[] }>();

/**
 * The services a professional type can offer (the directory's service filter), kept in memory for an hour like the
 * API's own cache header; null when they cannot be read (the directory works without the filter).
 */
export async function readProfessionalServices(locale: Locale, type: ProfessionalType): Promise<ProfessionalService[] | null> {
  const client = rendererClient();
  if (!client) return null;
  const kept = serviceLists.get(type);
  if (kept && Date.now() - kept.at < SERVICES_KEEP_MS) return kept.services;
  try {
    const services = await client.get('/reference/professional-services', { locale, query: { type } });
    serviceLists.set(type, { at: Date.now(), services });
    return services;
  } catch {
    return null;
  }
}
