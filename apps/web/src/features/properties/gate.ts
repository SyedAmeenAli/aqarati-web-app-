import type { RendererClient } from '../../api/server';
import { goneFromDetails, isListingId, listingRoute, slugRedirect, type Gone } from './listing';

// The listing detail gate of proxy.ts. A page cannot answer 301 or 410 (redirect() answers 308, notFound() 404),
// so the proxy reads the listing once before the page renders: a wrong or missing slug answers 301 to the canonical
// URL, an expired listing 410. Everything else, a non-UUID id, the renderer not configured or an API failure goes on
// to the page, which shows the listing, the not-found page (404) or the error page.

export type GateResult = { kind: 'pass' } | { kind: 'redirect'; location: string } | { kind: 'gone'; gone: Gone };

const PASS: GateResult = { kind: 'pass' };

/**
 * The gate waits at most this long for the API: a slow answer lets the request go on to the page, which reads the
 * listing with the full renderer timeout. A slow API so adds at most this to a visitor's wait.
 */
export const GATE_TIMEOUT_MS = 3_000;

export async function listingGate(pathname: string, client: RendererClient | null): Promise<GateResult> {
  const route = listingRoute(pathname);
  if (!route || !client || !isListingId(route.id)) return PASS;
  let result;
  try {
    result = await client.lookup('/properties/{property_id}', { locale: route.locale, params: { property_id: route.id } }, { timeoutMs: GATE_TIMEOUT_MS });
  } catch {
    // Logged by the renderer client; the page reads again and shows the error page with a request id.
    return PASS;
  }
  if (!result.found) {
    const gone = goneFromDetails(result.details);
    return gone ? { kind: 'gone', gone } : PASS;
  }
  const location = slugRedirect(route, result.body.slug);
  return location ? { kind: 'redirect', location } : PASS;
}
