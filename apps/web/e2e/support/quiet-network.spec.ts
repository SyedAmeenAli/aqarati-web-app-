import { expect, networkFetches, test } from './test';

// The shared network helper (test.ts): every test's browser keeps Web Vitals and CSP reports to itself and fetches
// each build file, font, brand file and listing photo once per worker, so a run against staging stays well under
// the edge limit per address. Pages, client-router data and API calls always go to the server.

// The server refuses this body (400, not a known report type), so a 204 can only come from the helper.
const NOT_A_REPORT = '{"type":"e2e-helper-check","name":"LCP"}';

test('telemetry sent with fetch is answered in the browser and recorded, never by the server', async ({ page, telemetry }) => {
  await page.goto('/en');
  const status = await page.evaluate(async (body) => {
    const response = await fetch('/_telemetry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
    return response.status;
  }, NOT_A_REPORT);
  expect(status).toBe(204);
  expect(telemetry).toContain(NOT_A_REPORT);
});

test('telemetry sent with sendBeacon (as the site does) is recorded too', async ({ page, telemetry }) => {
  await page.goto('/en');
  const queued = await page.evaluate((body) => navigator.sendBeacon('/_telemetry', new Blob([body], { type: 'application/json' })), NOT_A_REPORT);
  expect(queued).toBe(true);
  await expect.poll(() => telemetry.includes(NOT_A_REPORT)).toBe(true);
});

// The effect (no beacon reaches the server when a test closes its page) shows in the staging edge log.
test('a telemetry beacon becomes a normal page request, other beacons stay beacons', async ({ page }) => {
  await page.goto('/en');
  // Answered here, so the check never sends a real request to the server under test.
  await page.route('**/e2e-other-beacon', (route) => route.fulfill({ status: 204 }));
  const types: Record<string, string> = {};
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname === '/_telemetry' || pathname === '/e2e-other-beacon') types[pathname] = request.resourceType();
  });
  await page.evaluate((body) => {
    navigator.sendBeacon('/_telemetry', new Blob([body], { type: 'application/json' }));
    navigator.sendBeacon('/e2e-other-beacon', 'x');
  }, NOT_A_REPORT);
  await expect.poll(() => Object.keys(types).length).toBe(2);
  expect(types['/_telemetry']).toBe('fetch');
  expect(types['/e2e-other-beacon']).toBe('ping');
});

// A leaving page is no longer routed: its reports would reach the server (staging run 3 of T316-AF1). Once a page
// is hidden or leaving, the helper drops telemetry in the page, so nothing is sent at all. Each case copies the
// site: a page script listens on window in the capture phase (as Web Vitals may) and reports when the event fires.
const CONTROL = '{"type":"e2e-helper-check","name":"control"}';

for (const leaveBy of ['pagehide', 'visibilitychange'] as const) {
  test(`once a page is leaving (${leaveBy}), its telemetry beacon sends nothing`, async ({ page, telemetry }) => {
    await page.goto('/en');
    const sent: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/_telemetry') sent.push(request.postData() ?? '');
    });
    const queued = await page.evaluate(
      ({ body, event }) =>
        new Promise<boolean>((resolve) => {
          addEventListener(event, () => resolve(navigator.sendBeacon('/_telemetry', new Blob([body], { type: 'application/json' }))), true);
          if (event === 'pagehide') {
            dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }));
          } else {
            Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
            document.dispatchEvent(new Event('visibilitychange'));
          }
        }),
      { body: NOT_A_REPORT, event: leaveBy },
    );
    // As the real sendBeacon: the site sees the report as queued and does not try fetch instead.
    expect(queued).toBe(true);
    // A control report sent afterwards (plain fetch, still answered here) arrives; the dropped one never came before
    // it. (The site's own reports from before the page left may be in the list too.)
    await page.evaluate((body) => fetch('/_telemetry', { method: 'POST', body }), CONTROL);
    await expect.poll(() => sent.includes(CONTROL)).toBe(true);
    expect(sent).not.toContain(NOT_A_REPORT);
    expect(telemetry).not.toContain(NOT_A_REPORT);
  });
}

test('a build file is fetched from the server once per worker and then served from memory', async ({ page, context }) => {
  await page.goto('/en');
  const script = await page.evaluate(() => [...document.scripts].map((s) => s.src).find((src) => src.includes('/_next/static/'))!);
  expect(networkFetches(script)).toBe(1);
  const again = await context.newPage();
  await again.goto('/ar');
  await again.evaluate(async (url) => (await fetch(url)).status, script);
  expect(networkFetches(script)).toBe(1);
});

// A private page (private, no-store): on staging the CDN keeps public pages such as /en for one TTL (lib/cache.ts),
// nonce included, so only a page the CDN never stores shows whether the helper lets every load reach the server.
test('pages always go to the server with their real headers (a new CSP nonce on every load)', async ({ page }) => {
  const nonce = async () => /'nonce-([^']+)'/.exec((await page.goto('/en/sign-in'))?.headers()['content-security-policy'] ?? '')?.[1];
  const first = await nonce();
  const second = await nonce();
  expect(first).toBeTruthy();
  expect(second).not.toBe(first);
});

test('a static file that fails is not kept: the next request goes to the server again', async ({ page, baseURL }) => {
  await page.goto('/en');
  const url = new URL('/_next/static/chunks/does-not-exist-e2e.js', baseURL).href;
  const statuses = await page.evaluate(async (target) => [(await fetch(target)).status, (await fetch(target)).status], url);
  expect(statuses).toEqual([404, 404]);
  expect(networkFetches(url)).toBe(2);
});
