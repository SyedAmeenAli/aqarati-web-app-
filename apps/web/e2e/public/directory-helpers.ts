import AxeBuilder from '@axe-core/playwright';
import type { BrowserContext, Page } from '@playwright/test';
import { expect } from '../support/test';
import { FAKE_RENDERER_URL, MEDIA_ORIGIN } from './servers';

// Shared by the directory specs (firms, projects, maintenance providers, Aqarati Brokers): the browser's own API
// calls answered from the fake renderer API, a Maps stand-in, axe, and the checks every public directory page meets.

/** The browser's API calls on any https host (the local API origin, or the staging one with E2E_BASE_URL). */
const BROWSER_API = /^https:\/\/[^/]+\/api\/v1\//;

/** What the test does to the browser's API calls: wait before answering, or fail the next few. */
export interface ApiState {
  delayMs: number;
  failures: number;
  calls: string[];
}

/** Answers the browser's own public API calls ("load more", the map, reviews) from the fake renderer API (the shared one by default). */
export async function installBrowserApi(context: BrowserContext, renderer = FAKE_RENDERER_URL): Promise<ApiState> {
  const state: ApiState = { delayMs: 0, failures: 0, calls: [] };
  await context.route(BROWSER_API, async (route) => {
    const request = route.request();
    const cors = {
      'access-control-allow-origin': request.headers()['origin'] ?? '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET',
      'access-control-expose-headers': 'X-Request-ID, Retry-After',
    };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    state.calls.push(request.url());
    if (state.delayMs) await new Promise((resolve) => setTimeout(resolve, state.delayMs));
    if (state.failures > 0) {
      state.failures--;
      return route.fulfill({
        status: 500,
        headers: { ...cors, 'content-type': 'application/json' },
        body: JSON.stringify({ error: { code: 'INTERNAL', message: 'x', request_id: 'r', details: [] } }),
      });
    }
    const url = new URL(request.url());
    const answer = await fetch(`${renderer}${url.pathname}${url.search}`, {
      headers: { authorization: 'Bearer renderer-local', 'accept-language': request.headers()['accept-language'] ?? 'en' },
    });
    return route.fulfill({ status: answer.status, headers: { ...cors, 'content-type': 'application/json' }, body: await answer.text() });
  });
  return state;
}

/** A stand-in for the Maps script: a map that reports its box, markers that can be counted. */
export const mapsStub = (callback: string) => `
window.__maps = { markers: [], map: null };
window.google = { maps: { importLibrary: async (name) => name === 'maps'
  ? { Map: class {
      constructor(element, options) { this.box = { w: 52, s: 17, e: 59, n: 25 }; this.handlers = {}; window.__maps.map = this; setTimeout(() => this.fire('idle'), 20); }
      addListener(event, handler) { (this.handlers[event] ||= []).push(handler); }
      fire(event) { (this.handlers[event] || []).forEach((handler) => handler()); }
      getBounds() { const b = this.box; return { getSouthWest: () => ({ lat: () => b.s, lng: () => b.w }), getNorthEast: () => ({ lat: () => b.n, lng: () => b.e }) }; }
    } }
  : { Marker: class {
      constructor(options) { this.options = options; window.__maps.markers.push(this); }
      setMap() { this.gone = true; }
      addListener() {}
    } } } };
window[${JSON.stringify(callback)}]();
`;

export type MapsWindow = { __maps: { markers: { gone?: boolean }[]; map: { box: object; fire(event: string): void } } };

/** Media host images answered in the browser, and the storage notice already seen. */
export async function preparePublicPages(context: BrowserContext): Promise<void> {
  await context.route(`${MEDIA_ORIGIN}/**`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="100%" height="100%" fill="#2f6f5e"/><text x="48" y="62" font-size="44" text-anchor="middle" fill="#fff">G</text></svg>',
    }),
  );
  await context.addInitScript(() => {
    try {
      localStorage.setItem('aqarati.storageNoticeSeen', '1');
    } catch {
      // Storage off: the notice shows.
    }
  });
}

export async function seriousAxe(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`);
}

export const rendererRequests = async (renderer = FAKE_RENDERER_URL) => (await (await fetch(`${renderer}/__requests`)).json()) as { path: string; query: string }[];

/** Headings of the page body in order: each one is at most one level below the one before. */
export async function headingLevels(page: Page) {
  return page.evaluate(() => [...document.querySelectorAll('main h1, main h2, main h3, main h4')].map((heading) => Number(heading.tagName[1])));
}
export function expectHeadingOrder(levels: number[]) {
  expect(levels[0]).toBe(1);
  levels.forEach((level, index) => index > 0 && expect(level, `heading ${index}`).toBeLessThanOrEqual(levels[index - 1]! + 1));
}

/** No card covers another: no two cards of a list share more than a pixel of area. */
export async function expectNoCardOverlap(page: Page) {
  const overlaps = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll('.org-card, .project-card, .property-card, .category-card')].map((element) => element.getBoundingClientRect());
    let count = 0;
    boxes.forEach((a, index) =>
      boxes.slice(index + 1).forEach((b) => {
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) count++;
      }),
    );
    return count;
  });
  expect(overlaps).toBe(0);
}

const BANNED = ['96890000001', '+968', 'Sample Owner', '7654321', 'LIC-445566', 'cr_number', 'licence_number', 'phone_e164', 'tel:', 'wa.me', 'mailto:'];
export function expectNoContactData(html: string) {
  for (const banned of BANNED) expect(html, banned).not.toContain(banned);
  expect(html).not.toMatch(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/);
}

export function expectPublicHeaders(response: Awaited<ReturnType<Page['goto']>>) {
  const headers = response?.headers() ?? {};
  expect(headers['cache-control']).toMatch(/^public, s-maxage=\d+, stale-while-revalidate=\d+$/);
  expect(headers['set-cookie']).toBeUndefined();
}
