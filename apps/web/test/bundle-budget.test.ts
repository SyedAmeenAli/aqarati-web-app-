import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkBudget, formatReport } from '../scripts/bundle-budget.mjs';

let dir = '';
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function write(path: string, text: string | Buffer): void {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
}

// Random bytes barely compress, so the gzip size is close to the length (1 KB = 1024 bytes).
const random = (kb: number) => randomBytes(kb * 1024);

interface Route {
  /** Path of the page under app/, as Next.js names its entry, e.g. /[locale]/(auth)/sign-in/page. */
  entry: string;
  /** What the user sees, e.g. /[locale]/sign-in. */
  route: string;
  /** Client entry (layout, page, built-in) → the chunks it loads. */
  entries: Record<string, string[]>;
}

/** A .next folder like the one next build writes, with the given chunks and routes. */
function nextOutput(chunks: Record<string, number>, rootMainFiles: string[], routes: Route[], polyfillFiles: string[] = []): string {
  dir = mkdtempSync(join(tmpdir(), 'budget-'));
  for (const [name, kb] of Object.entries(chunks)) write(name, random(kb));
  write('build-manifest.json', JSON.stringify({ polyfillFiles, rootMainFiles, pages: { '/_app': [] } }));
  write('app-path-routes-manifest.json', JSON.stringify(Object.fromEntries(routes.map((r) => [r.entry, r.route]))));
  for (const r of routes) {
    const manifest = { moduleLoading: { prefix: '' }, clientModules: {}, entryCSSFiles: {}, entryJSFiles: r.entries };
    write(
      join('server', 'app', `${r.entry}_client-reference-manifest.js`),
      `globalThis.__RSC_MANIFEST = globalThis.__RSC_MANIFEST || {};\nglobalThis.__RSC_MANIFEST[${JSON.stringify(r.entry)}] = ${JSON.stringify(manifest)};\n`,
    );
  }
  return dir;
}

const shared = { 'static/chunks/main.js': 3, 'static/chunks/turbopack-runtime.js': 1 };
const root = Object.keys(shared);

describe('checkBudget (first-load JavaScript per route)', () => {
  it('passes when every route is within the budget and names the largest route', () => {
    const next = nextOutput({ ...shared, 'static/chunks/layout.js': 1, 'static/chunks/sign-in.js': 2 }, root, [
      { entry: '/[locale]/(public)/page', route: '/[locale]', entries: { '[project]/app/[locale]/layout': ['static/chunks/layout.js'] } },
      {
        entry: '/[locale]/(auth)/sign-in/page',
        route: '/[locale]/sign-in',
        entries: {
          '[project]/app/[locale]/layout': ['static/chunks/layout.js'],
          '[project]/app/[locale]/(auth)/sign-in/page': ['static/chunks/layout.js', 'static/chunks/sign-in.js'],
        },
      },
    ]);
    const result = checkBudget(next, 10);
    expect(result.ok).toBe(true);
    expect(result.routes).toHaveLength(2);
    expect(result.largest?.route).toBe('/[locale]/sign-in');
    expect(result.largest?.kb).toBeGreaterThan(6);
    expect(result.largest?.kb).toBeLessThan(8);
    expect(formatReport(result)).toContain('largest: /[locale]/sign-in');
  });

  it('fails when one route is over the budget and names that route with its size', () => {
    const next = nextOutput({ ...shared, 'static/chunks/small.js': 1, 'static/chunks/heavy.js': 12 }, root, [
      { entry: '/[locale]/(public)/page', route: '/[locale]', entries: { '[project]/app/[locale]/(public)/page': ['static/chunks/small.js'] } },
      {
        entry: '/[locale]/(auth)/signup/[purpose]/page',
        route: '/[locale]/signup/[purpose]',
        entries: { '[project]/app/[locale]/(auth)/signup/[purpose]/page': ['static/chunks/heavy.js'] },
      },
    ]);
    const result = checkBudget(next, 10);
    expect(result.ok).toBe(false);
    expect(result.failing.map((r) => r.route)).toEqual(['/[locale]/signup/[purpose]']);
    expect(result.failing[0]?.kb).toBeGreaterThan(10);
    const report = formatReport(result);
    expect(report).toContain('/[locale]/signup/[purpose]');
    expect(report).toContain(`${result.failing[0]?.kb} KB`);
  });

  it('counts a chunk once per route, however many layouts and pages list it', () => {
    // 4 KB shared + 5 KB layout chunk listed three times: 9 KB once, 19 KB if counted three times.
    const next = nextOutput({ ...shared, 'static/chunks/layout.js': 5 }, root, [
      {
        entry: '/[locale]/(account)/account/page',
        route: '/[locale]/account',
        entries: {
          '[project]/app/[locale]/layout': ['static/chunks/layout.js', 'static/chunks/main.js'],
          '[project]/app/[locale]/(account)/layout': ['static/chunks/layout.js'],
          '[project]/app/[locale]/(account)/account/page': ['static/chunks/layout.js'],
        },
      },
    ]);
    const result = checkBudget(next, 10);
    expect(result.ok).toBe(true);
    expect(result.routes[0]?.files).toBe(3);
    expect(result.routes[0]?.kb).toBeGreaterThan(8.5);
    expect(result.routes[0]?.kb).toBeLessThan(9.5);
  });

  it('checks each route on its own: the sum of all routes may be over the budget', () => {
    const next = nextOutput({ ...shared, 'static/chunks/a.js': 5, 'static/chunks/b.js': 5, 'static/chunks/c.js': 5 }, root, [
      { entry: '/a/page', route: '/a', entries: { '[project]/app/a/page': ['static/chunks/a.js'] } },
      { entry: '/b/page', route: '/b', entries: { '[project]/app/b/page': ['static/chunks/b.js'] } },
      { entry: '/c/page', route: '/c', entries: { '[project]/app/c/page': ['static/chunks/c.js'] } },
    ]);
    const result = checkBudget(next, 10);
    expect(result.ok).toBe(true);
    expect(result.routes).toHaveLength(3);
  });

  it('does not count the polyfills that only browsers without module support load', () => {
    const next = nextOutput(
      { ...shared, 'static/chunks/polyfills.js': 20 },
      root,
      [{ entry: '/[locale]/(public)/page', route: '/[locale]', entries: {} }],
      ['static/chunks/polyfills.js'],
    );
    expect(checkBudget(next, 10).ok).toBe(true);
  });

  it('names a route missing from the routes manifest by its entry without /page', () => {
    const next = nextOutput(shared, root, [{ entry: '/_not-found/page', route: '', entries: {} }]);
    write('app-path-routes-manifest.json', '{}');
    expect(checkBudget(next, 10).routes[0]?.route).toBe('/_not-found');
  });

  it('skips route handlers, which send no JavaScript', () => {
    const next = nextOutput(shared, root, [{ entry: '/[locale]/(public)/page', route: '/[locale]', entries: {} }]);
    write(join('server', 'app', 'healthz', 'route_client-reference-manifest.js'), 'globalThis.__RSC_MANIFEST["/healthz/route"] = {"entryJSFiles":{}};');
    expect(checkBudget(next, 10).routes.map((r) => r.route)).toEqual(['/[locale]']);
  });

  it('fails when the build output has no routes', () => {
    const result = checkBudget(nextOutput(shared, root, []), 10);
    expect(result.ok).toBe(false);
    expect(formatReport(result)).toMatch(/no routes/i);
  });

  it('fails when the build output has no JavaScript for the browser', () => {
    const result = checkBudget(nextOutput({}, [], [{ entry: '/[locale]/(public)/page', route: '/[locale]', entries: {} }]), 10);
    expect(result.ok).toBe(false);
    expect(formatReport(result)).toMatch(/no JavaScript/i);
  });

  it('fails when the build manifest lists no shared runtime (rootMainFiles)', () => {
    const next = nextOutput({ 'static/chunks/page.js': 1 }, [], [
      { entry: '/[locale]/(public)/page', route: '/[locale]', entries: { '[project]/app/[locale]/(public)/page': ['static/chunks/page.js'] } },
    ]);
    const result = checkBudget(next, 10);
    expect(result.ok).toBe(false);
    expect(formatReport(result)).toMatch(/rootMainFiles/);
  });

  it('fails with the file name when a route manifest has no entryJSFiles', () => {
    const next = nextOutput(shared, root, [{ entry: '/[locale]/(public)/page', route: '/[locale]', entries: {} }]);
    write(join('server', 'app', '[locale]', '(public)', 'page_client-reference-manifest.js'), 'globalThis.__RSC_MANIFEST["/[locale]/(public)/page"] = {"clientModules":{}};');
    expect(() => checkBudget(next, 10)).toThrow(/entryJSFiles.*page_client-reference-manifest\.js/);
  });

  it('fails when the folder is not a Next.js build output', () => {
    dir = mkdtempSync(join(tmpdir(), 'budget-'));
    const result = checkBudget(dir, 10);
    expect(result.ok).toBe(false);
    expect(formatReport(result)).toMatch(/build-manifest\.json/);
  });

  it('fails with the file name when a listed chunk is missing', () => {
    const next = nextOutput(shared, root, [
      { entry: '/[locale]/(public)/page', route: '/[locale]', entries: { '[project]/app/[locale]/(public)/page': ['static/chunks/gone.js'] } },
    ]);
    expect(() => checkBudget(next, 10)).toThrow(/gone\.js/);
  });
});
