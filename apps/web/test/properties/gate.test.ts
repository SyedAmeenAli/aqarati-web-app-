import { describe, expect, it, vi } from 'vitest';
import type { RendererClient } from '../../src/api/server';
import { GATE_TIMEOUT_MS, listingGate } from '../../src/features/properties/gate';

const ID = '0192f3a1-7b2c-7d4e-9f10-000000000101';

/** A renderer whose lookup gives this answer; records the calls. */
function renderer(answer: () => Promise<unknown>) {
  const lookup = vi.fn(answer);
  return { client: { get: vi.fn(), lookup } as unknown as RendererClient, lookup };
}

const found = (slug?: string) => async () => ({ found: true, body: { id: ID, slug } });
const missing = (details: { field: string; code: string }[] = []) => async () => ({ found: false, details });

describe('listing gate (proxy)', () => {
  it('passes the canonical URL to the page', async () => {
    const { client, lookup } = renderer(found('villa-in-bawshar'));
    await expect(listingGate(`/en/properties/${ID}/villa-in-bawshar`, client)).resolves.toEqual({ kind: 'pass' });
    expect(lookup).toHaveBeenCalledWith('/properties/{property_id}', { locale: 'en', params: { property_id: ID } }, { timeoutMs: GATE_TIMEOUT_MS });
    expect(GATE_TIMEOUT_MS).toBe(3_000);
  });

  it('redirects (301) a wrong or missing slug to the canonical URL', async () => {
    const { client } = renderer(found('villa-in-bawshar'));
    await expect(listingGate(`/ar/properties/${ID}/old`, client)).resolves.toEqual({ kind: 'redirect', location: `/ar/properties/${ID}/villa-in-bawshar` });
    await expect(listingGate(`/en/properties/${ID}`, client)).resolves.toEqual({ kind: 'redirect', location: `/en/properties/${ID}/villa-in-bawshar` });
  });

  it('answers gone (410) for an expired listing, with its category and listing type', async () => {
    const { client } = renderer(
      missing([
        { field: 'status', code: 'expired' },
        { field: 'category', code: 'agriculture' },
        { field: 'listing_type', code: 'buy' },
      ]),
    );
    await expect(listingGate(`/en/properties/${ID}/x`, client)).resolves.toEqual({ kind: 'gone', gone: { category: 'agriculture', listingType: 'buy' } });
  });

  it('passes a hidden, pending, rejected or unknown listing to the page, which answers 404', async () => {
    const { client } = renderer(missing());
    await expect(listingGate(`/en/properties/${ID}/x`, client)).resolves.toEqual({ kind: 'pass' });
  });

  it('never calls the API for a non-UUID id, another section or without the renderer', async () => {
    const { client, lookup } = renderer(found('x'));
    for (const path of ['/en/properties/123/x', '/en/properties/abc', '/en/properties', '/en', '/en/brokers/x/y']) {
      await expect(listingGate(path, client), path).resolves.toEqual({ kind: 'pass' });
    }
    await expect(listingGate(`/en/properties/${ID}/x`, null)).resolves.toEqual({ kind: 'pass' });
    expect(lookup).not.toHaveBeenCalled();
  });

  it('passes to the page when the API fails (the page then shows the error page)', async () => {
    const { client } = renderer(async () => {
      throw new Error('down');
    });
    await expect(listingGate(`/en/properties/${ID}/x`, client)).resolves.toEqual({ kind: 'pass' });
  });
});
