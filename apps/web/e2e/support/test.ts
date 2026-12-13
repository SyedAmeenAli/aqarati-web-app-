import { test as base, type BrowserContext } from '@playwright/test';

export { expect } from '@playwright/test';

// Every e2e test imports `test` from here. Its automatic fixture keeps the run's network traffic small, so a run
// against staging stays well under the web edge's per-address limit (Cloud Armor, 300 requests a minute; T316-AF1):
// - Web Vitals reports to /_telemetry (fetch, or sendBeacon turned into a page request) are answered in the browser
//   (204) and recorded in `telemetry` (CSP reports the browser sends by itself, through Reporting-Endpoints, are not
//   page requests and still reach the server; a test run causes none);
// - the site's build files, Trusted Types policy, fonts and brand mark, and listing photos on the media host, are
//   fetched from the server once per worker and then served from memory (they never change within a deploy).
// Pages, client-router data and API calls always go to the server: they are what the tests check.

type Kept = { status: number; headers: Record<string, string>; body: Buffer };

/** Kept for the whole worker: every test of the worker reuses these files. */
const KEPT = new Map<string, Kept>();
/** Server fetches per URL made by the helper, for its own tests. */
const FETCHES = new Map<string, number>();

/** How often the helper fetched this URL from the server in this worker. */
export function networkFetches(url: string): number {
  return FETCHES.get(url) ?? 0;
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
/** Listing photos: a public WebP variant on any https media host, never with a query string. */
const PHOTO = /^https:\/\/[^/?#]+\/public\/[a-z]+\/property\/[^?#]+\.webp$/;

async function quietNetwork(context: BrowserContext, origin: string, telemetry: string[]) {
  const site = escape(origin);
  const files = new RegExp(`^${site}/(_next/static/|fonts/|brand/|trusted-types\\.js$)`);
  const keep = async (route: Parameters<Parameters<BrowserContext['route']>[1]>[0]) => {
    const request = route.request();
    if (request.method() !== 'GET') return route.fallback();
    const url = request.url();
    let kept = KEPT.get(url);
    if (!kept) {
      FETCHES.set(url, (FETCHES.get(url) ?? 0) + 1);
      let response;
      try {
        response = await route.fetch();
      } catch {
        // As without the helper: the file fails to load.
        return route.abort();
      }
      // A kept file never replays a cookie.
      const headers = response.headers();
      delete headers['set-cookie'];
      kept = { status: response.status(), headers, body: await response.body() };
      // Only a good answer is kept: a failure goes to the server again next time.
      if (response.ok()) KEPT.set(url, kept);
    }
    await route.fulfill(kept);
  };
  await context.route(files, keep);
  await context.route(PHOTO, keep);
  // The site reports Web Vitals with sendBeacon. A beacon outlives its page and is not routed, so it would reach the
  // server: in tests a telemetry beacon is sent as a normal page request instead, which the route below answers.
  // The requests of a hidden or leaving page are not routed either (the site reports there, on visibilitychange and
  // pagehide), so from that moment the page drops its telemetry and sends nothing. Both listeners are on window in
  // the capture phase, the first stop of either event, and are added before any page script: they run before the
  // site's own listeners, on window or on document.
  await context.addInitScript(() => {
    let leaving = false;
    addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') leaving = true;
    }, true);
    addEventListener('pagehide', () => {
      leaving = true;
    }, true);
    const beacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (url, data) => {
      const target = new URL(String(url), location.href);
      if (target.origin !== location.origin || target.pathname !== '/_telemetry') return beacon(url, data);
      if (!leaving) fetch(url, { method: 'POST', body: data ?? null }).catch(() => {});
      return true;
    };
  });
  await context.route(new RegExp(`^${site}/_telemetry$`), async (route) => {
    telemetry.push(route.request().postData() ?? '');
    await route.fulfill({ status: 204 });
  });
}

export const test = base.extend<{ telemetry: string[] }>({
  /** The reports the pages sent to /_telemetry in this test (answered in the browser, never sent). */
  telemetry: [
    async ({ context, baseURL }, use) => {
      const sent: string[] = [];
      await quietNetwork(context, new URL(baseURL!).origin, sent);
      await use(sent);
      // The test is over. Reports still on their way (Web Vitals arrive after load) must not reach the server once
      // the routes are gone: leave each page (about:blank) while the routes still answer, which cancels anything
      // else it would send, then close the pages.
      await Promise.all(context.pages().map((page) => page.goto('about:blank', { timeout: 5_000 }).catch(() => {})));
      await Promise.all(context.pages().map((page) => page.close().catch(() => {})));
    },
    { auto: true },
  ],
});
