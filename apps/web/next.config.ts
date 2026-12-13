import type { NextConfig } from 'next';
import { blocklistPath } from './scripts/password-blocklist.mjs';
import { buildVersion } from './src/lib/version';

// This folder is the app root: the repository has other lock files (apps/api, tools).
const root = import.meta.dirname;

// Baseline response headers (architecture 130.1). The Content-Security-Policy needs a new nonce per response,
// so proxy.ts sets it on every page. No header here sets a cookie.
const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), payment=(), geolocation=(self)' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
];

const config: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  reactStrictMode: true,
  // The commit's short SHA in CI (Dockerfile ARG BUILD_ID); a random ID for local builds.
  generateBuildId: async () => process.env.BUILD_ID || null,
  // year.month.DDHHmm of the build time (UTC), compared with the API's min_web_build by the reload banner.
  // PASSWORD_BLOCKLIST_PATH: the content-hashed common-password list in public/ (scripts/password-blocklist.mjs).
  env: { WEB_BUILD_VERSION: process.env.WEB_BUILD_VERSION || buildVersion(new Date()), PASSWORD_BLOCKLIST_PATH: blocklistPath() },
  outputFileTracingRoot: root,
  // The legal pages import their Markdown (copied by scripts/legal-texts.mjs) as text.
  turbopack: { root, rules: { '*.md': { type: 'raw' } } },
  // app/global-not-found.tsx: a server-rendered 404 for a root layout under [locale].
  experimental: { globalNotFound: true },
  // Browsers and crawlers ask for /favicon.ico whatever the page links: send them to the brand mark.
  async redirects() {
    return [{ source: '/favicon.ico', destination: '/brand/aqarati-mark.svg', permanent: true }];
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // Firebase's sign-in pages forwarded by proxy.ts (T365): the SDK frames /__/auth/iframe in our own pages, and the
      // popup handler keeps its opener. HSTS, nosniff, Referrer-Policy and Permissions-Policy stay as above.
      ...['/__/auth/:path*', '/__/firebase/:path*'].map((source) => ({
        source,
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          // The browser default; a later rule cannot remove the baseline header, only replace it.
          { key: 'Cross-Origin-Opener-Policy', value: 'unsafe-none' },
        ],
      })),
      // Its name changes with its content.
      { source: '/password-blocklist/:file', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      // The web push service worker (T329): checked for updates on every registration, and run under its own policy
      // (it loads nothing; the pages' worker-src 'self' allows registering it).
      {
        source: '/firebase-messaging-sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache' },
          { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'" },
        ],
      },
      // Google and Apple sign-in open a popup from these pages (T365): it must keep its opener to report back.
      ...['/:locale(en|ar)/sign-in', '/:locale(en|ar)/signup', '/:locale(en|ar)/signup/:purpose'].map((source) => ({
        source,
        headers: [{ key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' }],
      })),
      // An invitation token is a secret: no request from the page carries its URL as Referer (the last match wins).
      { source: '/:locale/invite/:token', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }] },
    ];
  },
};

export default config;
