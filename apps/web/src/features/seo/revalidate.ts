import type { SitemapFeed, SitemapType } from './sitemap';

// POST /api/revalidate (architecture 129.3): the jobs service (T308) posts the paths an approval, edit, hide,
// suspension or expiry changed, with a Google OIDC ID token of jobs-sa whose audience is this service's own URL.
// Cloud Armor refuses the path from the internet (T313); this check is the second wall. Answers carry no body and
// no detail; the log has the path count only. After the 204 the jobs service invalidates the same paths on the CDN.

type Env = Record<string, string | undefined>;

export const MAX_PATHS = 100;
/** 100 paths of a few hundred characters fit well inside this. */
export const MAX_BODY_BYTES = 64 * 1024;
const MAX_PATH_LENGTH = 1024;

const PAGE = /^\/(en|ar)(\/[A-Za-z0-9._~-]+)*$/;
const SITEMAP_FILE = /^\/sitemaps\/([a-z]+)-(en|ar)(-[0-9]+)?\.xml$/;
const SITEMAP_INDEX = '/sitemap.xml';
const SELF_URL = /^https:\/\/[a-z0-9.-]+(:[0-9]+)?$/;
const SA_EMAIL = /^[a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com$/;

/** A page under /en or /ar (no dot segment), a sitemap file or the sitemap index. */
export function isRevalidatePath(path: string): boolean {
  if (path.length > MAX_PATH_LENGTH) return false;
  if (path === SITEMAP_INDEX || SITEMAP_FILE.test(path)) return true;
  return PAGE.test(path) && !path.split('/').some((segment) => segment === '.' || segment === '..');
}

/** The paths of a body { "paths": [...] } with 1 to 100 valid entries and nothing else, or null. */
export function parseRevalidateBody(body: unknown): string[] | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const keys = Object.keys(body);
  if (keys.length !== 1 || keys[0] !== 'paths') return null;
  const paths = (body as { paths: unknown }).paths;
  if (!Array.isArray(paths) || paths.length < 1 || paths.length > MAX_PATHS) return null;
  if (!paths.every((path): path is string => typeof path === 'string' && isRevalidatePath(path))) return null;
  return paths;
}

/** Checks a Google ID token's signature, expiry, issuer and audience; throws when any is wrong. */
export interface IdTokenVerifier {
  verify(token: string, audience: string): Promise<Record<string, unknown> | undefined>;
}

let warned = false;

/**
 * The caller check: a Bearer Google ID token for audience WEB_SELF_URL whose verified email is JOBS_SA_EMAIL.
 * Missing or malformed settings refuse every call.
 */
export function createCallerCheck({ verifier, env = process.env }: { verifier: IdTokenVerifier; env?: Env }) {
  const audience = env.WEB_SELF_URL ?? '';
  const email = env.JOBS_SA_EMAIL ?? '';
  const configured = SELF_URL.test(audience) && SA_EMAIL.test(email);
  return async function allowed(authorization: string | null): Promise<boolean> {
    if (!configured) {
      if (!warned) {
        warned = true;
        console.warn('web config: WEB_SELF_URL or JOBS_SA_EMAIL is missing or malformed; revalidation refuses every call');
      }
      return false;
    }
    const match = /^Bearer ([A-Za-z0-9._~+/=-]+)$/.exec(authorization ?? '');
    if (!match) return false;
    try {
      const payload = await verifier.verify(match[1]!, audience);
      return payload?.email === email && payload.email_verified === true;
    } catch {
      return false;
    }
  };
}

export interface RevalidateDeps {
  allowed: (authorization: string | null) => Promise<boolean>;
  /** Refreshes what the paths show (applyRevalidation). */
  revalidate: (paths: string[]) => void;
  log: (facts: { path_count: number }) => void;
}

const empty = (status: 204 | 400 | 401) => new Response(null, { status, headers: { 'Cache-Control': 'private, no-store' } });

/** The body as text, or null once it is larger than MAX_BODY_BYTES (stops reading there). */
async function readCapped(request: Request): Promise<string | null> {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function handleRevalidate(request: Request, deps: RevalidateDeps): Promise<Response> {
  // The caller first: a stranger's body is never read.
  if (!(await deps.allowed(request.headers.get('authorization')))) return empty(401);
  const type = (request.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
  if (type !== 'application/json') return empty(400);
  const text = await readCapped(request);
  if (text === null) return empty(400);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return empty(400);
  }
  const paths = parseRevalidateBody(body);
  if (!paths) return empty(400);
  deps.revalidate(paths);
  deps.log({ path_count: paths.length });
  return empty(204);
}

/**
 * What a revalidation refreshes. Pages render per request (nonce CSP) and the CDN keeps them (proxy.ts), so
 * revalidatePath alone may change nothing: the in-memory copies a page or sitemap is built from are dropped too, so
 * the next render (the CDN's next miss, after the jobs service invalidates the path) reads the API again.
 */
export function applyRevalidation(
  paths: readonly string[],
  { revalidatePath, forgetLatest, feed }: { revalidatePath: (path: string) => void; forgetLatest: () => void; feed: Pick<SitemapFeed, 'forget'> },
) {
  const types = new Set<SitemapType | 'static'>();
  let everyType = false;
  let page = false;
  for (const path of paths) {
    revalidatePath(path);
    if (path === SITEMAP_INDEX) everyType = true;
    const file = SITEMAP_FILE.exec(path);
    if (file) types.add(file[1] as SitemapType | 'static');
    if (PAGE.test(path)) page = true;
  }
  // The landing page's newest listings change with any listing; dropping them is cheap.
  if (page) forgetLatest();
  if (everyType) feed.forget();
  else if (types.size > 0) feed.forget([...types]);
}
