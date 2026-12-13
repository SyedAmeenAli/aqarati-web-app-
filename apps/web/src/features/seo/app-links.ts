import { cacheControl } from '../../lib/cache';
import { LOCALES } from '../../lib/locale';

// Universal Links (apple-app-site-association) and Android App Links (assetlinks.json) under /.well-known/: shared
// links of these pages open the app (T332); every other path stays in the browser. The values are public build
// settings from Mobile: IOS_APP_ID (TEAMID.bundle.id), ANDROID_APP_PACKAGE and ANDROID_CERT_SHA256 (release
// fingerprints, comma list). A missing or malformed value turns its file into a 404, never invalid JSON.

type Env = Record<string, string | undefined>;

/** The app-link paths after /en and /ar. */
export const APP_LINK_PATHS = [
  'properties/*/*',
  'professionals/*/*',
  'projects/*/*',
  'maintenance/providers/*/*',
  'brokers/*/*',
  'viewings/*',
  'bookings/*',
  'engagements/*',
  'reviews/*',
  'workspace/listings/*',
  'workspace/projects/*',
  'verification',
  'notifications',
] as const;

const IOS_APP_ID = /^[A-Z0-9]{10}\.[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*$/;
const ANDROID_PACKAGE = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const CERT_SHA256 = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

const warned = new Set<string>();
function warnOnce(name: string) {
  if (warned.has(name)) return;
  warned.add(name);
  console.warn(`web config: ${name} is malformed; its app-link file answers 404`);
}

export interface AppleAppSiteAssociation {
  applinks: { details: { appIDs: string[]; components: { '/': string }[] }[] };
}

export function appleAppSiteAssociation(env: Env = process.env): AppleAppSiteAssociation | null {
  const appId = env.IOS_APP_ID;
  if (!appId) return null;
  if (!IOS_APP_ID.test(appId)) {
    warnOnce('IOS_APP_ID');
    return null;
  }
  const paths = [...LOCALES.flatMap((locale) => APP_LINK_PATHS.map((path) => `/${locale}/${path}`)), '/invite/*'];
  return { applinks: { details: [{ appIDs: [appId], components: paths.map((path) => ({ '/': path })) }] } };
}

export type AssetLinks = {
  relation: string[];
  target: { namespace: 'android_app'; package_name: string; sha256_cert_fingerprints: string[] };
}[];

export function assetLinks(env: Env = process.env): AssetLinks | null {
  const pkg = env.ANDROID_APP_PACKAGE;
  const certs = env.ANDROID_CERT_SHA256;
  if (!pkg || !certs) return null;
  const fingerprints = certs.split(',').map((cert) => cert.trim());
  if (!ANDROID_PACKAGE.test(pkg) || !fingerprints.every((cert) => CERT_SHA256.test(cert))) {
    warnOnce('ANDROID_APP_PACKAGE or ANDROID_CERT_SHA256');
    return null;
  }
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: fingerprints },
    },
  ];
}

/**
 * 200 application/json (cached like public pages), or 404 with no body when the file is not configured. Outside
 * production (indexable false) it says noindex, like the pages.
 */
export function appLinkResponse(body: object | null, ttlSeconds: number, indexable = process.env.APP_ENV === 'production'): Response {
  const headers = new Headers({ 'Cache-Control': body === null ? 'private, no-store' : cacheControl('public', ttlSeconds) });
  if (!indexable) headers.set('X-Robots-Tag', 'noindex, nofollow');
  if (body === null) return new Response(null, { status: 404, headers });
  headers.set('Content-Type', 'application/json');
  return new Response(JSON.stringify(body), { status: 200, headers });
}
