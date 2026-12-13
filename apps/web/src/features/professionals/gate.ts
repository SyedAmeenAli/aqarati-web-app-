import type { RendererClient } from '../../api/server';
import { GATE_TIMEOUT_MS, type GateResult } from '../properties/gate';
import { DETAIL_SECTIONS, detailRoute, detailSlugRedirect, isDirectoryId, type DetailRoute } from './routes';

// The detail gate of proxy.ts (firm profiles, projects, Aqarati Brokers and maintenance providers), like the listing
// gate: a page cannot answer 301 (redirect() answers 308), so the proxy reads the item once and sends a wrong or
// missing slug to the canonical URL. Everything else (a malformed id, no renderer, an API failure, an item that is not
// public, such as a suspended provider or broker) goes on to the page, which shows the page, the not-found page (404)
// or the error page.

const PASS: GateResult = { kind: 'pass' };

/** The item of a detail URL, read for its slug. */
function lookup(route: DetailRoute, client: RendererClient) {
  const options = { timeoutMs: GATE_TIMEOUT_MS };
  const { locale, id } = route;
  switch (route.section) {
    case 'professionals':
      return client.lookup('/professionals/{professional_id}', { locale, params: { professional_id: id } }, options);
    case 'projects':
      return client.lookup('/projects/{project_id}', { locale, params: { project_id: id } }, options);
    case 'brokers':
      return client.lookup('/aqarati-brokers/{broker_id}', { locale, params: { broker_id: id } }, options);
    case 'maintenance/providers':
      return client.lookup('/maintenance/providers/{provider_id}', { locale, params: { provider_id: id } }, options);
  }
}

export async function directoryGate(pathname: string, client: RendererClient | null): Promise<GateResult> {
  const route = detailRoute(pathname, DETAIL_SECTIONS);
  if (!route || !client || !isDirectoryId(route.id)) return PASS;
  let slug: string | undefined;
  try {
    const result = await lookup(route, client);
    if (!result.found) return PASS;
    slug = result.body.slug;
  } catch {
    // Logged by the renderer client; the page reads again and shows the error page with a request id.
    return PASS;
  }
  const location = detailSlugRedirect(route, slug);
  return location ? { kind: 'redirect', location } : PASS;
}
