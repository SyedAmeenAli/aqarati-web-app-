// Fails the build when the first-load JavaScript of any route is larger than the budget in package.json
// (bundleBudget.jsGzipKb, gzipped). Run by npm run build after next build.
//
// First-load JavaScript of a route = every script the browser downloads to show that route on a fresh visit:
// the shared runtime (rootMainFiles in .next/build-manifest.json) plus the chunks of the route's layouts, page
// and the built-in error and not-found entries (all lists in entryJSFiles of the route's
// .next/server/app/<route>/page_client-reference-manifest.js). Each file counts once per route.
// Next.js 16 with Turbopack prints no first-load sizes, so this reads those manifests; for Next.js 16.4.6 they
// list exactly the <script> files of the served HTML. polyfillFiles are left out: they load with noModule, so
// only browsers without module support download them (as in the First Load JS figure Next.js used to print).
// Route handlers (healthz, robots.txt, _telemetry) send no JavaScript, so their route_ manifests are skipped.
// /en and /ar render the same [locale] route, so each route is checked once.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

// Pages only: a route handler's route_client-reference-manifest.js lists no browser JavaScript of its own.
const MANIFEST_NAME = 'page_client-reference-manifest.js';

/**
 * @typedef {{ route: string, files: number, kb: number }} RouteSize
 * @typedef {{ ok: boolean, budgetKb: number, routes: RouteSize[], failing: RouteSize[], largest: RouteSize | undefined, error?: string }} BudgetResult
 */

/** @param {string} path */
function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

/**
 * The route entry name and its entryJSFiles from a client reference manifest, without running the file.
 * @param {string} path
 * @returns {{ entry: string, entryJSFiles: Record<string, string[]> }}
 */
function readClientManifest(path) {
  const match = /__RSC_MANIFEST\[("(?:[^"\\]|\\.)*")\]\s*=\s*(\{[\s\S]*\});?\s*$/.exec(readFileSync(path, 'utf8'));
  if (!match?.[1] || !match[2]) throw new Error(`bundle: unexpected client reference manifest format: ${path}`);
  const { entryJSFiles } = JSON.parse(match[2]);
  // A Next.js upgrade that renames the list must fail here, not pass with the route under-counted.
  if (!entryJSFiles || typeof entryJSFiles !== 'object') throw new Error(`bundle: no entryJSFiles in ${path}`);
  return { entry: JSON.parse(match[1]), entryJSFiles };
}

/** @param {string} dir */
function clientManifests(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((item) => item.isFile() && item.name === MANIFEST_NAME)
    .map((item) => join(item.parentPath, item.name));
}

/**
 * First-load JavaScript of every route in a .next folder, gzipped, against a budget in KB (1 KB = 1024 bytes).
 * @param {string} nextDir
 * @param {number} budgetKb
 * @returns {BudgetResult}
 */
export function checkBudget(nextDir, budgetKb) {
  const buildManifest = join(nextDir, 'build-manifest.json');
  if (!existsSync(buildManifest)) {
    return { ok: false, budgetKb, routes: [], failing: [], largest: undefined, error: `no build-manifest.json in ${nextDir}: run next build first` };
  }
  /** @type {string[]} */
  const rootMainFiles = readJson(buildManifest).rootMainFiles ?? [];
  if (rootMainFiles.length === 0) {
    return { ok: false, budgetKb, routes: [], failing: [], largest: undefined, error: `no JavaScript in rootMainFiles (the shared runtime) of ${buildManifest}` };
  }
  const routesPath = join(nextDir, 'app-path-routes-manifest.json');
  /** @type {Record<string, string>} */
  const routeNames = existsSync(routesPath) ? readJson(routesPath) : {};

  /** @type {Map<string, number>} */
  const gzipBytes = new Map();
  /** @param {string} file */
  const size = (file) => {
    let bytes = gzipBytes.get(file);
    if (bytes === undefined) {
      const path = join(nextDir, file);
      if (!existsSync(path)) throw new Error(`bundle: ${file} is listed in the build manifests but missing from ${nextDir}`);
      bytes = gzipSync(readFileSync(path), { level: 9 }).length;
      gzipBytes.set(file, bytes);
    }
    return bytes;
  };

  /** @type {RouteSize[]} */
  const routes = clientManifests(join(nextDir, 'server', 'app')).map((path) => {
    const { entry, entryJSFiles } = readClientManifest(path);
    const files = new Set(rootMainFiles);
    for (const chunks of Object.values(entryJSFiles)) for (const chunk of chunks) files.add(chunk);
    const bytes = [...files].reduce((sum, file) => sum + size(file), 0);
    return { route: routeNames[entry] || entry.replace(/\/page$/, '') || '/', files: files.size, kb: Math.round((bytes / 1024) * 10) / 10 };
  });
  routes.sort((a, b) => b.kb - a.kb || a.route.localeCompare(b.route));

  const base = { budgetKb, routes, failing: routes.filter((r) => r.kb > budgetKb), largest: routes[0] };
  if (routes.length === 0) return { ...base, ok: false, error: `no routes with a client reference manifest under ${nextDir}` };
  const empty = routes.filter((r) => r.files === 0);
  if (empty.length > 0) return { ...base, ok: false, error: `no JavaScript found for ${empty.map((r) => r.route).join(', ')}` };
  return { ...base, ok: base.failing.length === 0 };
}

/**
 * Lines for the build log: every route with its size, then the verdict.
 * @param {BudgetResult} result
 */
export function formatReport(result) {
  const lines = result.routes.map((r) => `bundle: ${r.route}  ${r.kb} KB gzipped (${r.files} files)`);
  if (result.error) {
    lines.push(`bundle: ${result.error}`);
  } else if (result.failing.length > 0) {
    lines.push(`bundle: over the budget of ${result.budgetKb} KB first-load JavaScript per route:`);
    for (const r of result.failing) lines.push(`bundle:   ${r.route}  ${r.kb} KB`);
    lines.push('bundle: make those routes smaller; raise the budget only with review.');
  } else if (result.largest) {
    lines.push(`bundle: ${result.routes.length} routes within ${result.budgetKb} KB; largest: ${result.largest.route} ${result.largest.kb} KB gzipped`);
  }
  return lines.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const app = fileURLToPath(new URL('..', import.meta.url));
  const { jsGzipKb } = readJson(join(app, 'package.json')).bundleBudget;
  const result = checkBudget(join(app, '.next'), jsGzipKb);
  const report = formatReport(result);
  if (result.ok) {
    console.log(report);
  } else {
    console.error(report);
    process.exit(1);
  }
}
