import { NextResponse, type NextRequest } from 'next/server';
import { rendererClient, type RendererClient } from './src/api/server';
import { directoryGate } from './src/features/professionals/gate';
import { listingGate, type GateResult } from './src/features/properties/gate';
import { GONE_HEADER, goneHeaderValue } from './src/features/properties/listing';
import { hasUnknownParameter } from './src/features/properties/search';
import { cacheControl, htmlTtlSeconds, pageGroup } from './src/lib/cache';
import { contentSecurityPolicy, CSP_REPORT_GROUP, trustedTypesReportOnly } from './src/lib/csp';
import { publicConfig } from './src/lib/public-config';
import { siteOrigin } from './src/lib/seo';
import { isLocale, LOCALE_COOKIE, LOCALE_HEADER, preferredLocale } from './src/lib/locale';

/** Firebase's sign-in pages that the iPhone redirect needs on our own host (FIREBASE_AUTH_DOMAIN = the web host). */
const AUTH_PATH = /^\/__\/(auth|firebase)\/./;

/** Where /__/auth/* and /__/firebase/* are forwarded: the project's firebaseapp.com host; null for any other path. */
export function authForwardTarget(pathname: string, search: string, projectId: string | undefined): URL | null {
  return projectId && AUTH_PATH.test(pathname) ? new URL(`${pathname}${search}`, `https://${projectId}.firebaseapp.com`) : null;
}

/**
 * Every page lives under /en or /ar: other paths redirect to the visitor's language (saved choice, then
 * Accept-Language). Pages get a CSP with a new nonce, which Next.js puts on its own scripts, Trusted Types in
 * report-only mode, the csp reporting endpoint and the Cache-Control of their page group (src/lib/cache.ts; Next.js
 * keeps it, and replaces it with no-store when the render fails). Never sets a cookie.
 *
 * Detail URLs pass a gate first. Listings: src/features/properties/gate.ts. Firm profiles, projects, Aqarati Brokers
 * and maintenance providers: src/features/professionals/gate.ts (siteGate runs the listing gate, then this one). A wrong or missing slug answers
 * 301 (a page can only answer 308), and an expired listing 410: the page then shows the gone page, which it learns
 * from GONE_HEADER; this proxy sets that header on every page request, so a visitor's own value never reaches it.
 * Client-router (RSC) requests skip the gate.
 */
export function proxyWithGate(gate: (pathname: string) => Promise<GateResult>) {
  return async function proxy(request: NextRequest): Promise<NextResponse> {
    // Pages are read-only: the write routes (/_telemetry, /api/revalidate) never reach this proxy.
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new NextResponse(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    const { pathname } = request.nextUrl;
    // The project comes from the validated config, never from the request.
    const forward = authForwardTarget(pathname, request.nextUrl.search, publicConfig().firebase?.projectId);
    if (forward) {
      // Our cookies are never sent to Firebase.
      const forwarded = new Headers(request.headers);
      forwarded.delete('cookie');
      return NextResponse.rewrite(forward, { request: { headers: forwarded } });
    }
    const pathLocale = pathname.split('/')[1];
    if (!isLocale(pathLocale)) {
      const locale = preferredLocale({
        cookie: request.cookies.get(LOCALE_COOKIE)?.value,
        acceptLanguage: request.headers.get('accept-language') ?? undefined,
      });
      const target = request.nextUrl.clone();
      target.pathname = `/${locale}${pathname === '/' ? '' : pathname}`;
      const response = NextResponse.redirect(target, 307);
      response.headers.set('Vary', 'Accept-Language, Cookie');
      response.headers.set('Cache-Control', 'private, no-store');
      return response;
    }

    const appEnv = process.env.APP_ENV ?? 'development';
    const csp = contentSecurityPolicy({
      nonce: Buffer.from(crypto.randomUUID()).toString('base64'),
      appEnv,
      apiOrigin: process.env.API_PUBLIC_ORIGIN || undefined,
      mediaOrigin: process.env.MEDIA_PUBLIC_ORIGIN || undefined,
      // Checked by publicConfig: a malformed value turns sign-in off instead of breaking every page.
      authDomain: publicConfig().firebase?.authDomain,
      dev: process.env.NODE_ENV === 'development',
    });
    const rsc = request.headers.has('rsc') || request.nextUrl.searchParams.has('_rsc');
    const gated = rsc ? ({ kind: 'pass' } as const) : await gate(pathname);
    // A results URL with a parameter the page drops gets a redirect the CDN must not keep (hasUnknownParameter).
    const uncleanResults = pathname === `/${pathLocale}/properties` && hasUnknownParameter(request.nextUrl.searchParams);
    const cache = rsc || uncleanResults ? cacheControl('private', 0) : cacheControl(pageGroup(pathname), htmlTtlSeconds());
    if (gated.kind === 'redirect') {
      // The canonical path keeps the query (campaign links). With WEB_PUBLIC_ORIGIN the Location is on that origin;
      // without it, it is on the request's own origin, which Next.js sends as a relative Location. Either way a
      // cached 301 never carries a host the visitor chose (the e2e test checks the relative form).
      const target = new URL(`${gated.location}${request.nextUrl.search}`, siteOrigin() ?? request.nextUrl);
      const response = NextResponse.redirect(target, 301);
      response.headers.set('Cache-Control', cache);
      if (appEnv !== 'production') response.headers.set('X-Robots-Tag', 'noindex, nofollow');
      return response;
    }
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set(GONE_HEADER, gated.kind === 'gone' ? goneHeaderValue(gated.gone) : '');
    requestHeaders.set('Content-Security-Policy', csp);
    // For not-found pages, which get no route params. Always overwritten, so a visitor cannot choose it.
    requestHeaders.set(LOCALE_HEADER, pathLocale);
    const response = NextResponse.next({ status: gated.kind === 'gone' ? 410 : 200, request: { headers: requestHeaders } });
    response.headers.set('Content-Security-Policy', csp);
    response.headers.set('Content-Security-Policy-Report-Only', trustedTypesReportOnly());
    response.headers.set('Reporting-Endpoints', `${CSP_REPORT_GROUP}="/_telemetry"`);
    // Client-router data (RSC) of a page is never kept by the CDN: it must never be served as that page's HTML.
    response.headers.set('Cache-Control', cache);
    if (appEnv !== 'production') response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return response;
  };
}

/** The gate of this server: listing and other detail URLs are checked with the renderer client. */
export function siteGate(client: RendererClient | null) {
  return async (pathname: string): Promise<GateResult> => {
    const listing = await listingGate(pathname, client);
    return listing.kind === 'pass' ? directoryGate(pathname, client) : listing;
  };
}

/** The proxy of this server. */
export const proxy = proxyWithGate((pathname) => siteGate(rendererClient())(pathname));

export const config = {
  // Not for build files, the infrastructure routes, the favicon redirect (next.config.ts), the web app manifest,
  // the Trusted Types policy (public/trusted-types.js), the web push service worker (public/firebase-messaging-sw.js,
  // registered at the site root), the files copied by tokens/sync.mjs and
  // scripts/password-blocklist.mjs, the sitemaps and the two app-link files (no locale redirect), or the
  // revalidation endpoint (POST; it checks its own caller, src/features/seo/revalidate.ts).
  matcher: [
    '/((?!_next/|healthz$|_telemetry$|robots\\.txt$|manifest\\.webmanifest$|trusted-types\\.js$|firebase-messaging-sw\\.js$|favicon\\.ico$|brand/|fonts/|password-blocklist/|sitemap\\.xml$|sitemaps/[a-z0-9-]+\\.xml$|\\.well-known/apple-app-site-association$|\\.well-known/assetlinks\\.json$|api/revalidate$|api/v1/|identitytoolkit\\.googleapis\\.com/|securetoken\\.googleapis\\.com/).*)',
  ],
};
