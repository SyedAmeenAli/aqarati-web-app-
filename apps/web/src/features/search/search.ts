import { ApiError } from '../../api/errors';
import type { components } from '../../api/generated/openapi';
import { PRIVATE_ROBOTS } from '../../lib/seo';

// Global search rules shared by the search page and the / shortcut (GET /search, architecture 126).

export type SearchType = components['schemas']['SearchType'];

/** In the order the page shows the groups. */
export const SEARCH_TYPES: readonly SearchType[] = ['properties', 'professionals', 'providers'];

/** The contract's minLength and maxLength of q (parameter SearchQuery). */
export const SEARCH_MIN_LENGTH = 2;
export const SEARCH_MAX_LENGTH = 100;

export type QueryState = { kind: 'empty' } | { kind: 'tooShort'; min: number } | { kind: 'ok'; q: string };

/** The words of the link or the field: spaces collapsed as the API does, at most 100 characters sent. */
export function queryState(raw: string | null): QueryState {
  const words = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (words === '') return { kind: 'empty' };
  const characters = Array.from(words);
  if (characters.length < SEARCH_MIN_LENGTH) return { kind: 'tooShort', min: SEARCH_MIN_LENGTH };
  return { kind: 'ok', q: characters.slice(0, SEARCH_MAX_LENGTH).join('').trim() };
}

/** types= of the link: the known types in page order, once each; undefined (all three) when none is known. */
export function parseTypes(raw: string | null): SearchType[] | undefined {
  const asked = new Set((raw ?? '').split(',').map((type) => type.trim()));
  const types = SEARCH_TYPES.filter((type) => asked.has(type));
  return types.length > 0 ? types : undefined;
}

export type SearchFailure =
  | { kind: 'tooShort'; min: number }
  | { kind: 'rateLimited'; seconds: number | undefined }
  | { kind: 'error'; requestId: string | undefined };

/** What the page says about a failed search. The API names the query parameter `query.q` in error details. */
export function searchFailure(error: unknown): SearchFailure {
  if (!(error instanceof ApiError)) return { kind: 'error', requestId: undefined };
  if (error.status === 400 && error.details.some((detail) => detail.field === 'query.q' && detail.code === 'TOO_SHORT')) {
    return { kind: 'tooShort', min: SEARCH_MIN_LENGTH };
  }
  if (error.status === 429) return { kind: 'rateLimited', seconds: error.retryAfterSeconds };
  return { kind: 'error', requestId: error.requestId };
}

/**
 * The line under a company: its type's label, or the generic "Professional" for a type the API added after this
 * build (apps tolerate new enum values). Own keys only, so a type named like an Object property is unknown too.
 */
export function professionalLine(type: string, texts: { professional: string; professionalTypes: Record<string, string> }): string {
  return Object.hasOwn(texts.professionalTypes, type) ? texts.professionalTypes[type]! : texts.professional;
}

/**
 * Robots of the search page: never indexed anywhere; links followed in production only (elsewhere every page is
 * noindex, nofollow, src/lib/seo.ts).
 */
export function searchRobots(env: Record<string, string | undefined> = process.env): { index: false; follow: boolean } {
  return env.APP_ENV === 'production' ? { index: false, follow: true } : PRIVATE_ROBOTS;
}

interface KeyLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  target: unknown;
}

const TYPING = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/** "/" outside any field and without a modifier focuses the search field. */
export function isSearchShortcut(event: KeyLike): boolean {
  if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return false;
  const target = event.target as { tagName?: string; isContentEditable?: boolean } | null;
  if (!target) return true;
  return !TYPING.has(target.tagName ?? '') && !target.isContentEditable;
}
