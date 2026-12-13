import { describe, expect, it, vi } from 'vitest';
import type { RendererClient } from '../../src/api/server';
import { GATE_TIMEOUT_MS } from '../../src/features/properties/gate';
import { directoryGate } from '../../src/features/professionals/gate';
import { DETAIL_SECTIONS, canonicalDetailPath, detailRoute, detailSlugRedirect } from '../../src/features/professionals/routes';
import { BROKER_ID, PROVIDER_ID } from './fixtures';

function renderer(answer: () => Promise<unknown>) {
  const lookup = vi.fn(answer);
  return { client: { get: vi.fn(), lookup } as unknown as RendererClient, lookup };
}
const found = (slug?: string) => async () => ({ found: true, body: { slug } });
const missing = async () => ({ found: false, details: [] });

describe('provider and broker URLs', () => {
  it('reads a provider and a broker URL with every detail section', () => {
    expect(detailRoute(`/en/maintenance/providers/${PROVIDER_ID}/blue-pipe`, DETAIL_SECTIONS)).toEqual({ locale: 'en', section: 'maintenance/providers', id: PROVIDER_ID, slug: ['blue-pipe'] });
    expect(detailRoute(`/ar/brokers/${BROKER_ID}`, DETAIL_SECTIONS)).toEqual({ locale: 'ar', section: 'brokers', id: BROKER_ID, slug: [] });
    for (const path of ['/en/maintenance', '/en/maintenance/plumber', '/en/maintenance/providers', '/en/maintenance/providers/', '/en/brokers', '/en/brokers/']) {
      expect(detailRoute(path, DETAIL_SECTIONS), path).toBeNull();
    }
  });

  it('keeps the firm and project sections as the default (other sections are not read without being asked for)', () => {
    expect(detailRoute(`/en/brokers/${BROKER_ID}/salim-a`)).toBeNull();
    expect(detailRoute(`/en/maintenance/providers/${PROVIDER_ID}/x`)).toBeNull();
  });

  it('writes the canonical path of a provider and a broker and sends a wrong slug there', () => {
    expect(canonicalDetailPath('maintenance/providers', 'ar', PROVIDER_ID, 'blue-pipe')).toBe(`/ar/maintenance/providers/${PROVIDER_ID}/blue-pipe`);
    expect(canonicalDetailPath('brokers', 'en', BROKER_ID, undefined)).toBe(`/en/brokers/${BROKER_ID}`);
    const route = { locale: 'en' as const, section: 'brokers' as const, id: BROKER_ID, slug: ['old'] };
    expect(detailSlugRedirect(route, 'salim-a')).toBe(`/en/brokers/${BROKER_ID}/salim-a`);
    expect(detailSlugRedirect({ ...route, slug: ['salim-a'] }, 'salim-a')).toBeNull();
  });
});

describe('provider and broker gate (proxy)', () => {
  it('reads the provider and the broker once and passes the canonical URL', async () => {
    const provider = renderer(found('blue-pipe'));
    await expect(directoryGate(`/en/maintenance/providers/${PROVIDER_ID}/blue-pipe`, provider.client)).resolves.toEqual({ kind: 'pass' });
    expect(provider.lookup).toHaveBeenCalledWith('/maintenance/providers/{provider_id}', { locale: 'en', params: { provider_id: PROVIDER_ID } }, { timeoutMs: GATE_TIMEOUT_MS });
    const broker = renderer(found('salim-a'));
    await expect(directoryGate(`/ar/brokers/${BROKER_ID}/salim-a`, broker.client)).resolves.toEqual({ kind: 'pass' });
    expect(broker.lookup).toHaveBeenCalledWith('/aqarati-brokers/{broker_id}', { locale: 'ar', params: { broker_id: BROKER_ID } }, { timeoutMs: GATE_TIMEOUT_MS });
  });

  it('redirects (301) a wrong or missing slug', async () => {
    const provider = renderer(found('blue-pipe'));
    await expect(directoryGate(`/ar/maintenance/providers/${PROVIDER_ID}/old`, provider.client)).resolves.toEqual({ kind: 'redirect', location: `/ar/maintenance/providers/${PROVIDER_ID}/blue-pipe` });
    const broker = renderer(found('salim-a'));
    await expect(directoryGate(`/en/brokers/${BROKER_ID}`, broker.client)).resolves.toEqual({ kind: 'redirect', location: `/en/brokers/${BROKER_ID}/salim-a` });
  });

  it('passes a suspended provider or broker (404 from the API) and an API failure to the page', async () => {
    const { client } = renderer(missing);
    await expect(directoryGate(`/en/maintenance/providers/${PROVIDER_ID}/x`, client)).resolves.toEqual({ kind: 'pass' });
    await expect(directoryGate(`/en/brokers/${BROKER_ID}/x`, client)).resolves.toEqual({ kind: 'pass' });
    const down = renderer(async () => {
      throw new Error('down');
    });
    await expect(directoryGate(`/en/brokers/${BROKER_ID}/x`, down.client)).resolves.toEqual({ kind: 'pass' });
  });

  it('never calls the API for a malformed id or a list page', async () => {
    const { client, lookup } = renderer(found('x'));
    for (const path of ['/en/brokers/x', '/en/brokers/123/x', `/en/brokers/${BROKER_ID.toUpperCase()}/x`, '/en/maintenance/providers/abc', '/en/maintenance/plumber', '/en/brokers', '/en/maintenance']) {
      await expect(directoryGate(path, client), path).resolves.toEqual({ kind: 'pass' });
    }
    expect(lookup).not.toHaveBeenCalled();
  });
});
