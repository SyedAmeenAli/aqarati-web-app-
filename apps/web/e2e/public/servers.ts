// Local end-to-end servers (playwright.config.ts). The main web server (port 3100) renders with the fake renderer
// API; three more show the other renderer states and the map view. Against a deployed environment (E2E_BASE_URL)
// none of them runs.
export const FAKE_RENDERER_PORT = 3199;
export const FAKE_RENDERER_URL = `http://localhost:${FAKE_RENDERER_PORT}`;
/** A web server whose API_INTERNAL_URL points at a port where nothing listens: the API is down. */
export const API_DOWN_PORT = 3101;
export const API_DOWN_URL = `http://localhost:${API_DOWN_PORT}`;
/** A web server without API_INTERNAL_URL, like staging before the renderer is wired. */
export const NO_RENDERER_PORT = 3102;
export const NO_RENDERER_URL = `http://localhost:${NO_RENDERER_PORT}`;
/** A web server with WEB_PUBLIC_ORIGIN and the app-link settings, for the sitemaps and /.well-known files. */
export const SITE_PORT = 3104;
export const SITE_URL = `http://localhost:${SITE_PORT}`;
/** A production web server (robots.txt for crawlers) with the Android settings only: no iOS app id. */
export const PRODUCTION_PORT = 3105;
export const PRODUCTION_URL = `http://localhost:${PRODUCTION_PORT}`;
/** The public origin of those two servers, the base of every sitemap URL. */
export const SITE_ORIGIN = 'https://www.example.test';
/** Synthetic app-link settings (a made-up team id and fingerprint). */
export const APP_LINKS = {
  IOS_APP_ID: 'ABCDE12345.test.aqarati.e2e',
  ANDROID_APP_PACKAGE: 'test.aqarati.e2e',
  ANDROID_CERT_SHA256: Array.from({ length: 32 }, () => 'AB').join(':'),
};

/** Synthetic caller settings of the revalidation endpoint on the SITE_PORT server. */
export const REVALIDATE_SETTINGS = {
  WEB_SELF_URL: 'https://aqarati-web-e2e.example.test',
  JOBS_SA_EMAIL: 'jobs-sa@example-project.iam.gserviceaccount.com',
};

/** Listings of the fake renderer API (fake-renderer-api.mjs, which keeps its own copy of these ids). */
export const LISTING = { id: '0192f3a1-7b2c-7d4e-9f10-000000000101', slug: 'listing-1' };
export const EXPIRED_ID = '0192f3a1-7b2c-7d4e-9f10-000000000901';
export const HIDDEN_ID = '0192f3a1-7b2c-7d4e-9f10-000000000902';
export const HOSTILE = { id: '0192f3a1-7b2c-7d4e-9f10-000000000903', slug: 'script-window-xss-1-script-flat-b-bold-b' };
/** The fake media host of the listing photos: the tests answer it in the browser (it is in the CSP img-src). */
export const MEDIA_ORIGIN = 'https://media.example.test';

/** A web server with a (made-up) browser Maps key: the directory shows its map view; the tests answer the Maps script in the browser. */
export const MAPS_PORT = 3103;
export const MAPS_URL = `http://localhost:${MAPS_PORT}`;

/**
 * The property results tests (results.spec.ts) have their own fake renderer API and two web servers (without and with
 * a Maps key), so their GET /properties calls never mix with the calls other tests look up in the shared log.
 */
export const RESULTS_RENDERER_PORT = 3197;
export const RESULTS_RENDERER_URL = `http://localhost:${RESULTS_RENDERER_PORT}`;
export const RESULTS_PORT = 3107;
export const RESULTS_URL = `http://localhost:${RESULTS_PORT}`;
export const RESULTS_MAPS_PORT = 3108;
export const RESULTS_MAPS_URL = `http://localhost:${RESULTS_MAPS_PORT}`;

/** Firms and projects of the fake renderer API (fake-renderer-api.mjs keeps its own copy of these ids). */
const org = (n: number) => `0192f3a1-7b2c-7d4e-9f10-${String(n).padStart(12, '0')}`;
/** A construction firm with 25 reviews, no projects, opening hours and an HQ pin. */
export const FIRM = { id: org(301), slug: 'gulf-builders', name: 'Gulf Builders' };
/** A developer with three projects and no reviews. */
export const DEVELOPER = { id: org(302), slug: 'al-noor-developers', name: 'Al Noor Developers' };
/** An architecture firm with no projects, no reviews, no opening hours. */
export const ARCHITECT = { id: org(303), slug: 'desert-rose-architects', name: 'Desert Rose Architects' };
export const HOSTILE_FIRM = { id: org(305), slug: 'img-src-x-onerror-window-xss-4-builders-b-bold-b' };
export const SUSPENDED_FIRM_ID = org(390);
export const PROJECT = { id: org(401), slug: 'bawshar-heights', name: 'Bawshar Heights' };
/** Seeb Villas: a developer project with no units. */
export const NO_UNITS_PROJECT = { id: org(402), slug: 'seeb-villas', name: 'Seeb Villas' };
/** A construction company's project: "Built by", no units. */
export const BUILT_PROJECT = { id: org(407), slug: 'seeb-family-homes', name: 'Seeb Family Homes' };
export const PENDING_PROJECT_ID = org(404);
export const SUSPENDED_PROJECT_ID = org(405);
export const HOSTILE_PROJECT = { id: org(406), slug: 'script-window-xss-3-script-towers-b-bold-b' };

/** Maintenance providers and Aqarati Brokers of the fake renderer API (fake-renderer-api.mjs keeps its own copy). */
/** A plumber and AC provider serving Bawshar and Seeb, with 9 ratings, 12 reviews, a logo and an office pin. */
export const PROVIDER = { id: org(601), slug: 'blue-pipe-plumbing', name: 'Blue Pipe Plumbing' };
/** A plumber serving Salalah only, no rating, no reviews. */
export const SALALAH_PROVIDER = { id: org(602), slug: 'salalah-pipes', name: 'Salalah Pipes' };
/** An AC provider without an office pin or a service area. */
export const NO_AREA_PROVIDER = { id: org(603), slug: 'cool-air-services', name: 'Cool Air Services' };
export const HOSTILE_PROVIDER = { id: org(604), slug: 'img-src-x-onerror-window-xss-6-pipes-b-bold-b' };
export const SUSPENDED_PROVIDER_ID = org(690);
/** A broker with two listings and 12 seller reviews. */
export const BROKER = { id: org(701), slug: 'salim-a', name: 'Salim A.' };
/** A broker with no listing and no review. */
export const NEW_BROKER = { id: org(702), slug: 'huda-r', name: 'Huda R.' };
export const HOSTILE_BROKER = { id: org(703), slug: 'b-noor-b' };
export const SUSPENDED_BROKER_ID = org(790);
